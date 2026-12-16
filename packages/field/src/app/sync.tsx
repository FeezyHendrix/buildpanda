import { Section } from "@/components/molecules/list-row";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { outboxRecordPath } from "@/db/outbox-context";
import { useProjects } from "@/hooks/use-projects";
import { useFieldSession } from "@/lib/field-session";
import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { useState } from "react";
import { Alert } from "@/platform/browser";
import { Badge, Button, Card, Spinner, Text } from "@/components/atoms";
import { Page } from "@/components/molecules/page";
import { ICON_BRAND } from "@/constants/colors";
import type { Db } from "@/db/client";
import { discardOutboxItem, retryOutboxItem } from "@/db/outbox";
import { useLocalDb } from "@/db/provider";
import { useOutboxRows } from "@/hooks/use-outbox";
import { useSyncState } from "@/lib/sync-provider";
const RESOURCE_LABELS: Record<string, string> = {
    rfis: "RFIs",
    "rfi-comments": "RFI responses",
    "daily-logs": "Daily logs",
    "daily-log-entries": "Daily log entries",
    "daily-log-activities": "Activity logs",
    "change-requests": "Change requests",
    "change-request-comments": "Change request comments",
    documents: "Document uploads",
    "material-orders": "Material orders",
    "look-aheads": "Look aheads",
    "material-approvals": "Material approvals",
    "material-approval-comments": "Approval comments",
    "drawing-markups": "Drawing markups",
    "drawing-markup-comments": "Markup comments",
};
function labelFor(resource: string): string {
    return RESOURCE_LABELS[resource] ?? resource;
}
function QueueList({ db, ready }: {
    db: Db;
    ready: boolean;
}) {
    const sync = useSyncState();
    const { data: projects = [] } = useProjects();
    const { selectProject } = useFieldSession();
    const { data: rows } = useOutboxRows(db);
    const pending = rows.filter((row) => row.status === "pending");
    const failed = rows.filter((row) => row.status === "failed");
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    async function retry(id: string) {
        setBusyId(id);
        try {
            await retryOutboxItem(db, id);
            await sync.syncNow();
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not retry this change.");
        }
        finally {
            setBusyId(null);
        }
    }
    // Native confirm: discarding drops a record the crew member wrote and the
    // app has no dialog molecule; the same pattern the delete screens use.
    function confirmDiscard(id: string, label: string) {
        Alert.alert("Discard this change?", `The ${label.toLowerCase()} change on this device will be removed and will not reach the server.`, [
            { text: "Keep", style: "cancel" },
            {
                text: "Discard",
                style: "destructive",
                onPress: () => {
                    setBusyId(id);
                    void discardOutboxItem(db, id).catch((cause) => {
                        setError(cause instanceof Error ? cause.message : "Could not discard this change.");
                    }).finally(() => setBusyId(null));
                },
            },
        ]);
    }
    if (!ready) {
        return (<div className="field-stack items-center py-10">
        <Spinner size="md"/>
      </div>);
    }
    if (rows.length === 0) {
        return (<Text tone="secondary" className="border border-line bg-surface px-4 py-3 text-sm">
        Nothing is waiting to sync on this device.
      </Text>);
    }
    return (<Card>
      {error ? <Text tone="danger" className="p-4">{error}</Text> : null}
      {[...failed, ...pending].map((item) => (<div key={item.id} className="field-stack border-b border-hairline px-4 py-3">
          <div className="field-stack flex-row items-center gap-2">
            <Text weight="semibold" className="flex-1 text-sm">
              {item.title}
            </Text>
            <Badge tone={item.status === "failed" ? "danger" : "info"}>{item.status}</Badge>
          </div>
          <Text tone="secondary" className="pt-1 text-xs">
            {projects.find(project => project.id === item.projectId)?.name ?? item.projectId} · {labelFor(item.resource)}
          </Text>
          {outboxRecordPath(item.resource, item.entityId) ? <Button variant="secondary" onPress={() => {
                    selectProject(item.projectId);
                    router.push(outboxRecordPath(item.resource, item.entityId) as never);
                }}>Open record to review or repair</Button> : null}
          {item.lastError ? (<Text tone="danger" className="pt-1 text-xs">
              {item.lastError}
            </Text>) : (<Text tone="secondary" className="pt-1 text-xs">
              Attempt {item.attempts + 1}
            </Text>)}
          {item.status === "failed" ? (<div className="field-stack flex-row gap-2 pt-3">
              <Button variant="secondary" onPress={() => retry(item.id)} loading={busyId === item.id} disabled={busyId !== null || !sync.isOnline} className="flex-1">
                Retry
              </Button>
              <Button variant="danger" onPress={() => confirmDiscard(item.id, labelFor(item.resource))} disabled={busyId !== null} className="flex-1">
                Discard
              </Button>
            </div>) : null}
        </div>))}
    </Card>);
}
function SyncPage() {
    const { db, ready } = useLocalDb();
    const sync = useSyncState();
    const [flushing, setFlushing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function retryNow() {
        if (!db || flushing)
            return;
        setFlushing(true);
        setError(null);
        try {
            await sync.syncNow();
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not sync. Your changes are still saved.");
        }
        finally {
            setFlushing(false);
        }
    }
    return (<Page title="Sync" onBack={() => goBack()} showSync={false} footer={<Button onPress={retryNow} loading={flushing} disabled={!ready || !db || !sync.isOnline}>
          Sync now
        </Button>}>
      {sync.needsSignIn ? (<div className="field-stack mb-4 gap-3 bg-warning-50 p-4">
          <Text>Your session has expired. Sign in again to sync. Your saved changes remain on this device.</Text>
          <Button onPress={() => router.push("/sign-in")}>Sign in again</Button>
        </div>) : null}
      {error ? <Text tone="danger" className="pb-4">{error}</Text> : null}
      <Card className="p-4">
        <div className="field-stack flex-row items-center gap-3">
          <div className="field-stack h-11 w-11 items-center justify-center rounded-full bg-primary-50">
            <Ionicons name={sync.isOnline ? "cloud-done-outline" : "cloud-offline-outline"} size={22} color={ICON_BRAND}/>
          </div>
          <div className="field-stack min-w-0 flex-1">
            <Text weight="bold" className="text-base">
              {sync.failedCount ? "Some records did not upload" : sync.pendingCount ? (sync.isOnline ? "Uploading your records" : "Waiting for signal") : "Everything is uploaded"}
            </Text>
            <Text tone="secondary" className="pt-0.5 text-sm">
              {sync.isOnline ? "Connected" : "Offline. Your work is saved on this device"}{sync.pendingCount ? ` · ${sync.pendingCount} waiting` : ""}{sync.failedCount ? ` · ${sync.failedCount} failed` : ""}
            </Text>
          </div>
        </div>
      </Card>

      {db && sync.pendingCount + sync.failedCount > 0 ? <div className="pt-4"><Section title="In the queue"><QueueList db={db} ready={ready}/></Section></div> : null}
    </Page>);
}
export default withProjectPermission(SyncPage, "/sync");
