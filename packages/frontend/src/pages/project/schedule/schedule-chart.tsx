import { useState, type ReactNode } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { Gantt, type GanttCellKey, type GanttLinkRequest, type GanttRow, type GanttZoom } from "@buildpanda/gantt/react";
import "@buildpanda/gantt/gantt.css";
import { Button } from "@/components/atoms/button";
import { ToggleSwitch } from "@/components/atoms/toggle-switch";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import type { ProgrammeSchedule } from "@/api/programme-schedule";

const ZOOM_ITEMS = [
  { value: "day", label: "Days" },
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
] as const;

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  );
}

/** What each mark on the chart means; shape as well as colour, so it reads without colour. */
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-grey-450" aria-label="Chart legend">
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-bar)]" />} label="Task" />
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-critical)]" />} label="Critical" />
      <LegendItem swatch={<span className="h-1.5 w-4 bg-[var(--bpg-summary)]" />} label="Summary" />
      <LegendItem swatch={<span className="size-2.5 rotate-45 bg-[var(--bpg-milestone)]" />} label="Milestone" />
      <LegendItem swatch={<span className="h-1 w-4 bg-[var(--bpg-baseline)]" />} label="Baseline" />
      <LegendItem swatch={<span className="h-0.5 w-4 bg-[var(--bpg-float)]" />} label="Float" />
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] border border-[var(--bpg-muted-edge)] bg-[var(--bpg-muted-bar)]" />} label="Delay" />
    </div>
  );
}

function OutOfStep({ schedule, canEdit, rescheduling, onReschedule }: { schedule: ProgrammeSchedule; canEdit: boolean; rescheduling: boolean; onReschedule(): void }) {
  const count = schedule.outOfStep.length;
  if (count === 0) return null;
  const names = schedule.outOfStep.slice(0, 3).map((a) => a.name).join(", ");
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3D9A8] bg-[#FFF8EB] px-3 py-2 text-xs text-black-500">
      <p>
        {count} {count === 1 ? "activity no longer follows" : "activities no longer follow"} its links or pinned date ({names}
        {count > 3 ? ` and ${count - 3} more` : ""}).
        {canEdit ? " Reschedule to move them, as Microsoft Project would." : " A schedule manager can reschedule them."}
      </p>
      {canEdit ? (
        <Button size="sm" variant="secondary" loading={rescheduling} onClick={onReschedule}>
          Reschedule
        </Button>
      ) : null}
    </div>
  );
}

interface ScheduleChartProps {
  rows: GanttRow[];
  schedule: ProgrammeSchedule | undefined;
  canEdit: boolean;
  editor: {
    move(id: string, start: string): void;
    resize(id: string, finish: string): void;
    link(request: GanttLinkRequest): void;
    unlink(request: { predecessorId: string; successorId: string }): void;
    editCell(id: string, key: GanttCellKey, value: string): void;
    undo(): void;
    redo(): void;
    canUndo: boolean;
    canRedo: boolean;
  };
  reschedule: { run(): void; pending: boolean };
  onAddTask?(afterId: string | null): void;
  onOpen(id: string): void;
}

/**
 * The programme chart in its frame: the controls above it (zoom, float,
 * baseline, undo, add), a notice when saved dates no longer follow their
 * links, then the chart. Editing is wired only for schedule managers.
 */
export function ScheduleChart({ rows, schedule, canEdit, editor, reschedule, onAddTask, onOpen }: ScheduleChartProps) {
  const [zoom, setZoom] = useState<GanttZoom>("week");
  const [showFloat, setShowFloat] = useState(false);
  const [showBaseline, setShowBaseline] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="bp-gantt-frame border-[0.5px] border-border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEEEE] px-3 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <FilterTabs items={ZOOM_ITEMS} value={zoom} onChange={setZoom} ariaLabel="Timescale" />
          <label className="flex items-center gap-2 text-xs text-black-500">
            <ToggleSwitch size="sm" checked={showFloat} onChange={setShowFloat} ariaLabel="Show float" />
            Float
          </label>
          <label className="flex items-center gap-2 text-xs text-black-500">
            <ToggleSwitch size="sm" checked={showBaseline} onChange={setShowBaseline} ariaLabel="Show baseline" />
            Baseline
          </label>
        </div>
        {canEdit ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={editor.undo} disabled={!editor.canUndo} aria-label="Undo">
              <Undo2 className="size-4" strokeWidth={1.5} />
            </Button>
            <Button size="sm" variant="ghost" onClick={editor.redo} disabled={!editor.canRedo} aria-label="Redo">
              <Redo2 className="size-4" strokeWidth={1.5} />
            </Button>
            {onAddTask ? (
              <Button size="sm" variant="secondary" onClick={() => onAddTask(selected)}>
                Add task
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {schedule ? <OutOfStep schedule={schedule} canEdit={canEdit} rescheduling={reschedule.pending} onReschedule={reschedule.run} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <p className="text-xs text-grey-450">
          {canEdit
            ? "Drag a bar to move it, drag its right end to change its length, and drag from a dot onto another bar to link them. Double-click a cell to edit it."
            : "Red bars are on the critical path: any slip there moves the finish."}
        </p>
        <Legend />
      </div>
      <Gantt
        rows={rows}
        calendar={schedule?.calendar ?? { workingDays: [1, 2, 3, 4, 5, 6] }}
        zoom={zoom}
        today={today}
        showFloat={showFloat}
        showBaseline={showBaseline}
        readOnly={!canEdit}
        height="min(72dvh, 760px)"
        selectedId={selected}
        onSelect={setSelected}
        onMove={editor.move}
        onResize={editor.resize}
        onLink={editor.link}
        onUnlink={editor.unlink}
        onEditCell={editor.editCell}
        onOpen={onOpen}
        label="Programme of work"
      />
    </div>
  );
}

ScheduleChart.displayName = "ScheduleChart";
