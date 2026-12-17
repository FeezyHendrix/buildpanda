import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { Badge, PendingBadge, Spinner, Text } from "@/components/atoms";
import { ICON_BRAND, ICON_FAINT } from "@/constants/colors";
import { UnassignedLogs } from "@/components/molecules/unassigned-logs";
import { ListRow } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { SearchableList } from "@/components/molecules/searchable-list";
import type { Db } from "@/db/client";
import { todayIso } from "@/db/daily-logs-repository";
import { useLocalDb } from "@/db/provider";
import { useDailyLogDays } from "@/hooks/use-daily-logs";
import { formatDayLabel } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import { useProjectAccess } from "@/lib/project-access-provider";
import { features } from "@/lib/feature-access";
function DayList({ db, projectId }: {
    db: Db;
    projectId: string;
}) {
    const { data, isPending } = useDailyLogDays(db, projectId);
    const today = todayIso();
    const hasToday = data.some((d) => d.logDate === today);
    const { allows } = useProjectAccess();
    return (<SearchableList data={data} loading={isPending} fields={(day) => [
            day.logDate,
            formatDayLabel(day.logDate),
            day.summary,
            day.logDate === today ? "Today" : "",
        ]} placeholder="Search logs by date or summary" emptyTitle="No logs yet" emptyBody="A daily log records weather, crew and what happened on site." header={<>
          <UnassignedLogs db={db} projectId={projectId}/>
        </>} renderItem={(day) => (<ListRow title={`${formatDayLabel(day.logDate) || day.logDate}${day.logDate === today ? " · Today" : ""}`} meta={[`${day.totalHours}h logged`, day.summary].filter(Boolean).join(" · ")} onPress={() => router.push(`/tools/daily-log/${day.logDate}`)} trailing={day.isVoided ? <Badge>Void</Badge> : day.isPendingSync ? <PendingBadge /> : undefined}/>)}/>);
}
function DailyLogIndex() {
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    return (<Page stageScope scroll={false} buildingScope title="Daily log" onBack={() => goBack()} create={{ label: "Write today's log", permission: features.dailyLog.actions.create, onPress: () => router.push(`/tools/daily-log/new?date=${todayIso()}`) }}>
      {ready && db && projectId ? (<DayList key={projectId} db={db} projectId={projectId}/>) : (<div className="field-stack items-center py-12">
          <Spinner size="md"/>
        </div>)}
    </Page>);
}
export default withProjectPermission(DailyLogIndex, "/tools/daily-log");
