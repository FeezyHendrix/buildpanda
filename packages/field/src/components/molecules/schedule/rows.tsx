import { Badge, PendingBadge, Text, type BadgeTone } from "@/components/atoms";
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
function Chip({ label, tone }: {
    label: string;
    tone: BadgeTone;
}) {
    return (<Badge tone={tone}>{label}</Badge>);
}
const Row = ({ title, subtitle, right }: {
    title: string;
    subtitle: string;
    right: React.ReactNode;
}) => (<div className="field-stack min-h-16 w-full flex-row text-left items-center gap-3 border-b border-hairline px-4 py-3">
    <div className="field-stack min-w-0 flex-1">
      <Text weight="semibold" className="text-sm" numberOfLines={1}>
        {title}
      </Text>
      <Text tone="secondary" className="pt-0.5 text-xs" numberOfLines={1}>
        {subtitle}
      </Text>
    </div>
    {right}
  </div>);
export function ActivityRow({ activity }: {
    activity: Activity;
}) {
    return (<Row title={activity.name} subtitle={[activity.phaseName, activity.location].filter(Boolean).join(" · ") ||
            formatDateRange(activity.plannedStartAt, activity.plannedEndAt)} right={activity.isDelayed ? (<Chip label="Delayed" tone="danger"/>) : (<Chip label={activity.status} tone="neutral"/>)}/>);
}
export function StageRow({ stage }: {
    stage: Stage;
}) {
    return (<Row title={stage.name} subtitle={stage.dateRange ?? formatDateRange(stage.startDate, stage.endDate)} right={<Chip label={`${stage.progressPercent}%`} tone="info"/>}/>);
}
export function KeyDateRow({ keyDate }: {
    keyDate: KeyDate;
}) {
    return (<Row title={keyDate.label} subtitle={keyDate.actualDate
            ? `Actual ${formatShortDate(keyDate.actualDate) || "not set"}`
            : `Target ${formatShortDate(keyDate.targetDate) || "not set"}`} right={<Chip label={keyDate.status} tone="neutral"/>}/>);
}
export function LookAheadRow({ lookAhead, onPress, }: {
    lookAhead: LookAheadListItem;
    onPress: () => void;
}) {
    return (<button onClick={onPress} role="button" className="active:bg-surface-alt" type="button">
      <Row title={lookAhead.name} subtitle={`${formatDateRange(lookAhead.startDate, lookAhead.endDate)}${lookAhead.totalWorkers ? ` · ${lookAhead.totalWorkers} workers` : ""}`} right={lookAhead.isPendingSync ? <PendingBadge /> : <Chip label={lookAhead.status} tone="neutral"/>}/>
    </button>);
}
