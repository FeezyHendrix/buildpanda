import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { RFI_STATUS_LABELS } from "@/api/rfis";
import type { LocalRfi } from "@/db/rfis-repository";
import { Badge, PendingBadge, Spinner, Text } from "@/components/atoms";
import { ICON_FAINT } from "@/constants/colors";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useLocalRfis } from "@/hooks/use-local-rfis";
import { useFieldSession } from "@/lib/field-session";
function RfiRow({ rfi }: {
    rfi: LocalRfi;
}) {
    return (<button onClick={() => router.push(`/tools/rfis/${rfi.id}`)} role="button" className="min-h-16 flex-row items-center gap-3 border-b border-hairline px-4 py-3 active:bg-surface-alt" type="button">
      <div className="field-stack min-w-0 flex-1">
        <Text weight="semibold" className="text-sm" numberOfLines={1}>
          {rfi.number > 0 ? `#${rfi.number} · ` : ""}
          {rfi.subject}
        </Text>
        <Text tone="secondary" className="pt-0.5 text-xs" numberOfLines={1}>
          {RFI_STATUS_LABELS[rfi.status]}
          {rfi.ballInCourtName ? ` · Ball in court: ${rfi.ballInCourtName}` : ""}
        </Text>
      </div>

      {rfi.isPendingSync ? (<PendingBadge />) : (<Badge tone={rfi.priority === "High" ? "danger" : "neutral"}>{rfi.priority}</Badge>)}
      <Ionicons name="chevron-forward" size={18} color={ICON_FAINT}/>
    </button>);
}
/** Split out so the live query only mounts once the database is open. */
function RfiList({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data, isPending } = useLocalRfis(db, projectId);
    return (<SearchableList data={data} loading={isPending} fields={(row) => [
            row.subject,
            row.number > 0 ? `#${row.number}` : null,
            RFI_STATUS_LABELS[row.status],
            row.ballInCourtName,
            row.priority,
        ]} placeholder="Search RFIs" emptyTitle="No RFIs yet" emptyBody="Raise one when site needs an answer before work can continue." renderItem={(row) => <RfiRow rfi={row}/>}/>);
}
function Rfis() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page stageScope scroll={false} title="RFIs" onBack={() => goBack()} rightButtons={<HeaderIconButton permission={features.rfis.actions.create} icon="add" label="New RFI" onPress={() => router.push("/tools/rfis/new")}/>}>
      {ready && db && projectId ? (<RfiList key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(Rfis, "/tools/rfis");
