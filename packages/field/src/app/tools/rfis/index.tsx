import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router } from "@/navigation";
import { RFI_STATUS_LABELS } from "@/api/rfis";
import type { LocalRfi } from "@/db/rfis-repository";
import { PendingBadge, Spinner } from "@/components/atoms";

import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useLocalRfis } from "@/hooks/use-local-rfis";
import { useFieldSession } from "@/lib/field-session";
function RfiRow({ rfi }: {
    rfi: LocalRfi;
}) {
    return (<ListRow title={rfi.subject} meta={<>
          {rfi.number > 0 ? `RFI-${rfi.number}` : "Not numbered yet"}
          {rfi.priority === "High" ? <span className="font-medium text-error-500"> · High priority</span> : null}
          {rfi.ballInCourtName ? ` · With ${rfi.ballInCourtName}` : ""}
        </>} onPress={() => router.push(`/tools/rfis/${rfi.id}`)} trailing={rfi.isPendingSync ? <PendingBadge /> : <StatusBadge status={rfi.status}/>}/>);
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
    return (<Page stageScope scroll={false} title="RFIs" onBack={() => goBack()} create={{ label: "New RFI", permission: features.rfis.actions.create, onPress: () => router.push("/tools/rfis/new") }}>
      {ready && db && projectId ? (<RfiList key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(Rfis, "/tools/rfis");
