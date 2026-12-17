import { PendingBadge } from "@/components/atoms";
import { ListRow, StatusBadge } from "@/components/molecules/list-row";
import type { Activity } from "@/api/activities";
import type { KeyDate } from "@/api/key-dates";
import type { Stage } from "@/api/stages";
import { formatDateRange, formatShortDate } from "@/lib/dates";
interface LookAheadListItem {
    name: string;
    startDate: string;
    endDate: string;
    totalWorkers: number | null;
    status: string;
    isPendingSync?: boolean;
}
export function ActivityRow({ activity, onPress }: {
    activity: Activity;
    onPress?: () => void;
}) {
    return (<ListRow onPress={onPress} title={activity.name} meta={[activity.phaseName, activity.location].filter(Boolean).join(" · ") || formatDateRange(activity.plannedStartAt, activity.plannedEndAt)} trailing={<StatusBadge status={activity.isDelayed ? "Delayed" : activity.status}/>}/>);
}
export function StageRow({ stage, onPress }: {
    stage: Stage;
    onPress?: () => void;
}) {
    return (<ListRow onPress={onPress} title={stage.name} meta={stage.dateRange ?? formatDateRange(stage.startDate, stage.endDate)} trailing={<span className="text-base font-semibold tabular-nums text-ink">{stage.progressPercent}%</span>}>
            <span className="mt-2 block h-1.5 overflow-hidden bg-grey-100"><span className="block h-1.5 bg-primary-500" style={{ width: `${stage.progressPercent}%` }}/></span>
        </ListRow>);
}
export function KeyDateRow({ keyDate, onPress }: {
    keyDate: KeyDate;
    onPress?: () => void;
}) {
    return (<ListRow onPress={onPress} title={keyDate.label} meta={keyDate.actualDate ? `Actual ${formatShortDate(keyDate.actualDate) || "not set"}` : `Target ${formatShortDate(keyDate.targetDate) || "not set"}`} trailing={<StatusBadge status={keyDate.status}/>}/>);
}
export function LookAheadRow({ lookAhead, onPress, }: {
    lookAhead: LookAheadListItem;
    onPress: () => void;
}) {
    return (<ListRow title={lookAhead.name} meta={`${formatDateRange(lookAhead.startDate, lookAhead.endDate)}${lookAhead.totalWorkers ? ` · ${lookAhead.totalWorkers} crew` : ""}`} onPress={onPress} trailing={lookAhead.isPendingSync ? <PendingBadge /> : <StatusBadge status={lookAhead.status}/>}/>);
}
