import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router } from "@/navigation";
import { PendingBadge, Spinner } from "@/components/atoms";

import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useLocalLookAheads } from "@/hooks/use-local-look-aheads";
import { formatDateRange } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
function List({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data, isPending } = useLocalLookAheads(db, projectId);
    return (<SearchableList data={data} loading={isPending} fields={(row) => [row.name, row.status, formatDateRange(row.startDate, row.endDate)]} placeholder="Search look-aheads" emptyTitle="No look aheads yet" emptyBody="Create one to plan the next window of work with the crew." renderItem={(row) => (<ListRow title={row.name} meta={[formatDateRange(row.startDate, row.endDate), row.totalWorkers ? `${row.totalWorkers} crew` : null].filter(Boolean).join(" · ")} onPress={() => router.push(`/tools/look-aheads/${row.id}`)} trailing={row.isPendingSync ? <PendingBadge /> : <StatusBadge status={row.status}/>}/>)}/>);
}
function LookAheads() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page stageScope scroll={false} buildingScope title="Look aheads" onBack={() => goBack()} create={{ label: "New look ahead", permission: features.schedule.actions.create, onPress: () => router.push("/tools/look-aheads/new") }}>
      {ready && db && projectId ? (<List key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(LookAheads, "/tools/look-aheads");
