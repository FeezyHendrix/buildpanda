import { RecordHeader } from "@/components/molecules/record-header";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { useLocalSearchParams } from "@/navigation";
import { useMemo } from "react";
import { EmptyState, Spinner } from "@/components/atoms";
import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import { BuildingLabel } from "@/components/molecules/building-label";
import { Page } from "@/components/molecules/page";
import { useActivities } from "@/hooks/use-activities";
import { formatDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
function ActivityDetail() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const query = useActivities(projectId, true, null);
    const record = useMemo(() => (query.data ?? []).find((row) => row.id === id), [query.data, id]);
    return (<Page title="Activity" onBack={() => goBack()}>
      {query.isPending && !record ? (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>) : record ? (<div className="field-stack gap-4">
          
          <RecordHeader title={record.name} status={record.status}><BuildingLabel buildingId={record.buildingId}/></RecordHeader>
          <DetailFields fields={[
                { label: "Status", value: record.isDelayed ? `${record.status} · delayed` : record.status },
                { label: "Phase", value: record.phaseName },
                { label: "Location", value: record.location },
                { label: "Planned start", value: formatDate(record.plannedStartAt) },
                { label: "Planned end", value: formatDate(record.plannedEndAt) },
            ]}/>
        </div>) : (<EmptyState title="This record is no longer available."/>)}
    </Page>);
}
export default withProjectPermission(ActivityDetail, "/tools/schedule/activities/[id]");
