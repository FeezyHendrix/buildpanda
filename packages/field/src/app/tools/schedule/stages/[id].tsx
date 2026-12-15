import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import { useLocalSearchParams } from "@/navigation";
import { useMemo } from "react";
import { EmptyState, Spinner, Text } from "@/components/atoms";
import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import { BuildingLabel } from "@/components/molecules/building-label";
import { Page } from "@/components/molecules/page";
import { useStages } from "@/hooks/use-stages";
import { formatDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
function StageDetail() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const query = useStages(projectId, true, null);
    const record = useMemo(() => (query.data ?? []).find((row) => row.id === id), [query.data, id]);
    return (<Page title="Build stage" onBack={() => goBack()}>
      {query.isPending && !record ? (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>) : record ? (<div className="field-stack gap-4">
          <BuildingLabel buildingId={record.buildingId}/>
          <Text weight="bold" className="text-lg">
            {record.name}
          </Text>
          <DetailFields fields={[
                { label: "Status", value: record.status },
                { label: "Progress", value: `${Math.round(record.progressPercent)}%` },
                { label: "Dates", value: record.dateRange },
                { label: "Start", value: formatDate(record.startDate) },
                { label: "End", value: formatDate(record.endDate) },
            ]}/>
        </div>) : (<EmptyState title="This record is no longer available."/>)}
    </Page>);
}
export default withProjectPermission(StageDetail, "/tools/schedule/stages/[id]");
