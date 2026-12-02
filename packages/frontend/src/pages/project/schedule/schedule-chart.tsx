import { useMemo, type ReactNode } from "react";
import { Move } from "lucide-react";
import { Gantt, Willow, type IApi, type ILink, type ITask } from "@svar-ui/react-gantt";
import "@svar-ui/react-gantt/all.css";
import { GANTT_ZOOM } from "./schedule-utils";
import { ScheduleHistoryContext, scheduleColumns, type ScheduleHistory } from "./schedule-columns";

const ROW_HEIGHT = 40;
/** Each of the two header rows. */
const SCALE_ROW_HEIGHT = 34;

/** Month over week: "April 2026" over "5 Apr". The short week label leaves air in a 100px column. */
const SCHEDULE_SCALES = [
  { unit: "month", step: 1, format: (date: Date) => date.toLocaleString("en-US", { month: "long", year: "numeric" }) },
  { unit: "week", step: 1, format: (date: Date) => date.toLocaleString("en-GB", { day: "numeric", month: "short" }) },
];

function Hint() {
  return (
    <p className="flex items-center gap-2 text-xs text-grey-450">
      <Move className="size-3.5 shrink-0" strokeWidth={1.5} />
      Drag bars to reschedule. Changes save automatically.
    </p>
  );
}

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  );
}

/** What the three bar styles mean. */
function Legend() {
  return (
    <div className="flex items-center gap-4 text-xs text-grey-450" aria-label="Chart legend">
      <LegendItem swatch={<span className="size-2.5 bg-[#3E63B5]" />} label="Milestone" />
      <LegendItem swatch={<span className="size-2.5 bg-[#4FAE7B]" />} label="Task" />
      <LegendItem swatch={<span className="size-2.5 border border-[#F0B675] bg-[#FFFBEB]" />} label="Delay" />
    </div>
  );
}

/**
 * The programme chart in its frame: a hint and legend above, then the task grid
 * with its timeline. Editing (drag, undo, add) is only wired
 * for viewers who may change the schedule.
 */
export function ScheduleChart({
  tasks,
  links,
  rangeStart,
  rangeEnd,
  markers,
  canEdit,
  attach,
  history,
}: {
  tasks: ITask[];
  links: ILink[];
  rangeStart: Date | undefined;
  rangeEnd: Date | undefined;
  markers: { start: Date; text: string }[];
  canEdit: boolean;
  attach: (api: IApi) => void;
  history: ScheduleHistory;
}) {
  const columns = useMemo(() => scheduleColumns(canEdit), [canEdit]);
  // Tall enough for every row up to most of the screen; beyond that the chart scrolls inside its frame.
  const height = `min(${tasks.length * ROW_HEIGHT + SCALE_ROW_HEIGHT * 2 + 2}px, 70dvh)`;

  return (
    <div className="bp-gantt bp-schedule border-[0.5px] border-border bg-white">
      <div className="flex h-9 items-center justify-between border-b border-[#EEEEEE] px-3">
        {canEdit ? <Hint /> : <span />}
        <Legend />
      </div>
      <div style={{ height }} className="min-h-[240px] [&_.wx-willow-theme]:h-full">
        <ScheduleHistoryContext.Provider value={history}>
          <Willow>
            <Gantt
              tasks={tasks}
              links={links}
              scales={SCHEDULE_SCALES as never}
              columns={columns as never}
              start={rangeStart}
              end={rangeEnd}
              cellWidth={100}
              cellHeight={ROW_HEIGHT}
              scaleHeight={SCALE_ROW_HEIGHT}
              baselines
              zoom={GANTT_ZOOM}
              markers={markers}
              readonly={!canEdit}
              init={canEdit ? attach : undefined}
            />
          </Willow>
        </ScheduleHistoryContext.Provider>
      </div>
    </div>
  );
}

ScheduleChart.displayName = "ScheduleChart";
