import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import { RecordHeader } from "@/components/molecules/record-header";
import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import Ionicons from "@/components/atoms/icon";
import { router, useLocalSearchParams } from "@/navigation";
import { Alert } from "@/platform/browser";
import { canRecordDelivery } from "@/api/materials";
import { Button, EmptyState, Spinner, Text } from "@/components/atoms";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { MaterialApprovalStatusBadge } from "@/components/molecules/material-approval-status";
import { Page } from "@/components/molecules/page";
import { ICON_FAINT } from "@/constants/colors";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useDeleteMaterialOrder, useLocalMaterialOrder, useLocalMaterialOrders } from "@/hooks/use-local-materials";
import { useProjectAccess } from "@/hooks/use-project-access";
import { isApprovalStatus } from "@/api/material-approvals";
import { formatDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
const qty = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));
/** The sign-off this order relies on, or a plain note that there is none. */
function ApprovalLink({ approvalId, title, status }: {
    approvalId: string | null;
    title: string | null;
    status: string | null;
}) {
    if (!approvalId) {
        return (<div className="field-stack bg-surface-alt px-4 py-3">
        <Text tone="secondary" className="text-sm">No material approval covers this material.</Text>
      </div>);
    }
    return (<button role="button" onClick={() => router.push(`/tools/material-approvals/${approvalId}` as never)} className="min-h-14 flex-row items-center gap-3 border border-hairline bg-white px-4 py-3 active:bg-surface-alt" type="button">
      <div className="field-stack min-w-0 flex-1">
        <Text weight="semibold" tone="muted" className="text-xs">Material approval</Text>
        <Text weight="semibold" className="pt-0.5 text-sm" numberOfLines={1}>{title ?? "View approval"}</Text>
      </div>
      {status && isApprovalStatus(status) ? <MaterialApprovalStatusBadge status={status}/> : null}
      <Ionicons name="chevron-forward" size={18} color={ICON_FAINT}/>
    </button>);
}
function MaterialDetail({ db, projectId, orderId }: {
    db: Db;
    projectId: string;
    orderId: string;
}) {
    const { data: order } = useLocalMaterialOrder(db, orderId);
    // Opened straight from a link or after a reload, nothing has loaded this record yet.
    useLocalMaterialOrders(db, projectId, false);
    const { allows } = useProjectAccess();
    if (!order) {
        return (<EmptyState title="Not loaded yet" description="It appears here as soon as it loads."/>);
    }
    const receivable = canRecordDelivery(order.status) && !order.id.startsWith("local_");
    // Signing for goods books stock and cost, so it is the approver's act; the
    // crew logs what arrived and a manager accepts it onto the order.
    const canSign = allows(features.materialOrders.actions.receive);
    return (<div className="field-stack gap-4">
      <RecordHeader title={order.title || order.materialName} status={order.status} pending={order.isPendingSync}>
        <ApprovalLink approvalId={order.approvalId} title={order.approvalTitle} status={order.approvalStatus}/>
      </RecordHeader>
      <DetailFields fields={[
            { label: "Material", value: order.materialName },
            { label: "Ordered", value: `${qty(order.quantity)} ${order.unit}` },
            { label: "Delivered", value: `${qty(order.deliveredQuantity)} ${order.unit}${order.pendingDeliveryQty > 0 ? `, ${qty(order.pendingDeliveryQty)} waiting to upload` : ""}` },
            { label: "Supplier", value: order.supplier },
            { label: "Needed by", value: formatDate(order.neededBy) },
        ]}/>

      {receivable && canSign ? (<Button onPress={() => router.push(`/tools/materials/deliver/${order.id}` as never)}>Record a delivery</Button>) : receivable && allows(features.materialLog.actions.create) ? (<div className="field-stack gap-2">
          <Button variant="secondary" onPress={() => router.push(`/tools/material-log/new?orderId=${order.id}` as never)}>
            Log a delivery
          </Button>
          <Text tone="secondary" className="text-center text-xs">A manager approves it before it counts against this order.</Text>
        </div>) : null}
    </div>);
}
function MaterialOrderDetail() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    const removeRecord = useDeleteMaterialOrder(db, projectId);
    // Native confirm: deleting a site record is destructive and the app has no
    // undo, so it must not happen on a single stray tap.
    function confirmDelete() {
        if (!id)
            return;
        Alert.alert("Delete this order?", "This cannot be undone.", [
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
    return (<Page title="Material order" onBack={() => goBack()} rightButtons={id ? (<>
            <HeaderIconButton permission={features.materialOrders.actions.edit} icon="create-outline" label="Edit material order" onPress={() => router.push(`/tools/materials/edit/${id}` as never)}/>
            <HeaderIconButton permission={features.materialOrders.actions.remove} icon="trash-outline" label="Delete material order" onPress={confirmDelete}/>
          </>) : null}>
      {ready && db && projectId && id ? (<MaterialDetail db={db} projectId={projectId} orderId={id}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
    </Page>);
}
export default withProjectPermission(MaterialOrderDetail, "/tools/materials/[id]");
