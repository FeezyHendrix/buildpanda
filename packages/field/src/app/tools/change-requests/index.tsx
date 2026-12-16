import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router } from "@/navigation";
import { CHANGE_STATUS_LABELS } from "@/api/change-requests";
import { PendingBadge, Spinner } from "@/components/atoms";

import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useLocalChangeRequests } from "@/hooks/use-local-change-requests";
import { formatMoney } from "@/lib/money";
import { useFieldSession } from "@/lib/field-session";
function List({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data, isPending } = useLocalChangeRequests(db, projectId);
    return (<SearchableList data={data} loading={isPending} fields={(row) => [row.title, CHANGE_STATUS_LABELS[row.status]]} placeholder="Search change requests" emptyTitle="No change requests yet" emptyBody="Raise one when scope changes on site." renderItem={(row) => (<ListRow title={row.title} meta={[row.costImpact ? formatMoney(row.costImpact, row.currency) : null, row.timeImpactDays ? `${row.timeImpactDays} ${row.timeImpactDays === 1 ? "day" : "days"}` : null].filter(Boolean).join(" · ") || "No cost or time impact"} onPress={() => router.push(`/tools/change-requests/${row.id}`)} trailing={row.isPendingSync ? <PendingBadge /> : <StatusBadge status={row.status}/>}/>)}/>);
}
function ChangeRequests() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page stageScope scroll={false} title="Change requests" onBack={() => goBack()} create={{ label: "New change request", permission: features.changeRequests.actions.create, onPress: () => router.push("/tools/change-requests/new") }}>
      {ready && db && projectId ? (<List key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(ChangeRequests, "/tools/change-requests");
