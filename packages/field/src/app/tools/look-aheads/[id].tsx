import { ContentText } from "@/components/rich-text/rich-content";
import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router, useLocalSearchParams } from "@/navigation";
import { useMemo } from "react";
import { Alert } from "@/platform/browser";
import type { Activity } from "@/api/activities";
import { Badge, Card, EmptyState, PendingBadge, Spinner, Text, type BadgeTone } from "@/components/atoms";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { BuildingLabel } from "@/components/molecules/building-label";
import { Page } from "@/components/molecules/page";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useActivities } from "@/hooks/use-activities";
import { useDeleteLookAhead, useLocalLookAhead } from "@/hooks/use-local-look-aheads";
import { formatDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
const STATUS_TONE: Record<string, BadgeTone> = {
    Draft: "neutral",
    UnderReview: "warning",
    Approved: "success",
};
/**
 * The assigned activities, named from the cached programme. The row only
 * stores ids, so an activity the cache has not seen yet is still listed —
 * by id — rather than silently dropped from a planning record.
 */
function AssignedActivities({ activityIds, activities }: {
    activityIds: string[];
    activities: readonly Activity[];
}) {
    const byId = useMemo(() => new Map(activities.map((activity) => [activity.id, activity])), [activities]);
    return (<div className="field-stack gap-3">
      <Text weight="bold" className="text-base">
        Activities in this window
      </Text>
      {activityIds.length === 0 ? (<EmptyState title="No activities assigned" description="Edit this look ahead to pick the activities the crew will work on in this window."/>) : (<Card>
          {activityIds.map((activityId) => {
                const activity = byId.get(activityId);
                return (<div key={activityId} className="field-stack min-h-14 justify-center border-b border-hairline px-4 py-3">
                <Text weight="semibold" className="text-sm" numberOfLines={1}>
                  {activity?.name ?? "Activity not in the cached programme"}
                </Text>
                <Text tone="secondary" className="pt-0.5 text-xs" numberOfLines={1}>
                  {activity
                        ? [activity.phaseName, activity.location, activity.isDelayed ? "Delayed" : activity.status]
                            .filter(Boolean)
                            .join(" · ")
                        : activityId}
                </Text>
              </div>);
            })}
        </Card>)}
    </div>);
}
function LookAheadDetail({ db, projectId, lookAheadId }: {
    db: Db;
    projectId: string;
    lookAheadId: string;
}) {
    const { data: la } = useLocalLookAhead(db, lookAheadId);
    const activities = useActivities(projectId, true, null);
    if (!la) {
        return (<EmptyState title="This look ahead may not have synced yet."/>);
    }
    const tone = STATUS_TONE[la.status] ?? STATUS_TONE.Draft;
    return (<div className="field-stack gap-5">
      <div className="field-stack flex-row flex-wrap items-center gap-2">
        <Badge tone={tone}>{la.status}</Badge>
        {la.isPendingSync ? <PendingBadge /> : null}
      </div>

      <BuildingLabel buildingId={la.buildingId}/>
      <Text weight="bold" className="text-lg">{la.name}</Text>

      {la.description ? (<ContentText tone="secondary" className="text-sm leading-5" value={la.description}/>) : null}

      <Card>
        <div className="field-stack flex-row border-b border-hairline">
          <div className="field-stack flex-1 border-r border-hairline px-4 py-3">
            <Text weight="semibold" tone="muted" className="text-xs">Start</Text>
            <Text className="pt-0.5 text-sm">{formatDate(la.startDate) || la.startDate}</Text>
          </div>
          <div className="field-stack flex-1 px-4 py-3">
            <Text weight="semibold" tone="muted" className="text-xs">End</Text>
            <Text className="pt-0.5 text-sm">{formatDate(la.endDate) || la.endDate}</Text>
          </div>
        </div>
        {la.totalWorkers ? (<div className="field-stack px-4 py-3">
            <Text weight="semibold" tone="muted" className="text-xs">Total crew</Text>
            <Text className="pt-0.5 text-sm">{la.totalWorkers} workers</Text>
          </div>) : null}
      </Card>

      <AssignedActivities activityIds={la.activityIds} activities={activities.data ?? []}/>
    </div>);
}
function LookAheadDetailPage() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    const removeRecord = useDeleteLookAhead(db, projectId);
    // Native confirm: deleting a site record is destructive and the app has no
    // undo, so it must not happen on a single stray tap.
    function confirmDelete() {
        if (!id)
            return;
        Alert.alert("Delete this look ahead?", "This cannot be undone.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Delete",
                style: "destructive",
                onPress: () => {
                    void removeRecord(id).then(() => goBack()).catch((error: unknown) => {
                        Alert.alert("Could not delete this record", error instanceof Error ? error.message : "Please try again.");
                    });
                },
            },
        ]);
    }
    return (<Page title="Look ahead" onBack={() => goBack()} rightButtons={id ? (<>
            <HeaderIconButton permission={features.schedule.actions.edit} icon="create-outline" label="Edit look ahead" onPress={() => router.push(`/tools/look-aheads/edit/${id}` as never)}/>
            <HeaderIconButton permission={features.schedule.actions.remove} icon="trash-outline" label="Delete look ahead" onPress={confirmDelete}/>
          </>) : null}>
      {ready && db && projectId && id ? (<LookAheadDetail db={db} projectId={projectId} lookAheadId={id}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
    </Page>);
}
export default withProjectPermission(LookAheadDetailPage, "/tools/look-aheads/[id]");
