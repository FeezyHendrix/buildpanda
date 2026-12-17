import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { router } from "@/navigation";
import { materialOrderStatusLabel } from "@/api/materials";
import { PendingBadge, Spinner } from "@/components/atoms";

import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useLocalMaterialOrders } from "@/hooks/use-local-materials";
import { useFieldSession } from "@/lib/field-session";
function List({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data, isPending } = useLocalMaterialOrders(db, projectId);
    return (<SearchableList data={data} loading={isPending} fields={(row) => [
            row.title,
            row.materialName,
            row.supplier,
            materialOrderStatusLabel(row.status),
        ]} placeholder="Search materials or suppliers" emptyTitle="No material orders yet" emptyBody="Raise a request when site needs materials." renderItem={(row) => (<ListRow title={row.title || row.materialName} meta={[`${row.quantity} ${row.unit}`, row.supplier].filter(Boolean).join(" · ")} onPress={() => router.push(`/tools/materials/${row.id}`)} trailing={row.isPendingSync ? <PendingBadge /> : <StatusBadge status={row.status}/>}/>)}/>);
}
function Materials() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page stageScope scroll={false} title="Material orders" onBack={() => goBack()} create={{ label: "New material order", permission: features.materialOrders.actions.create, onPress: () => router.push("/tools/materials/new") }}>
      {ready && db && projectId ? (<List key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(Materials, "/tools/materials");
