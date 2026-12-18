import { useRef, useState } from "react";
import {
  DEFAULT_COLUMNS, FLOAT_COLUMN, Gantt, PROGRESS_COLUMN, RESOURCES_COLUMN,
  type GanttCellKey, type GanttChange, type GanttColumn, type GanttHandle, type GanttLinkRequest, type GanttPreview, type GanttRow,
} from "@buildpanda/gantt/react";
import "@buildpanda/gantt/gantt.css";
import { Button } from "@/components/atoms/button";
import type { ProgrammeSchedule } from "@/api/programme-schedule";
import { DEFAULT_CALENDAR } from "./schedule-gantt-data";
import { EditButtons, ScheduleChartToolbar, ScheduleLegend, type ChartView, type OptionalColumn } from "./schedule-chart-toolbar";
import { ScheduleTaskPanel } from "./schedule-task-panel";
import type { TaskStory } from "./schedule-reason";

const COLUMNS_KEY = "programme-columns:v1";
const DEFAULT_OPTIONAL: OptionalColumn[] = ["predecessors"];
const EXTRA: Record<Exclude<OptionalColumn, "predecessors">, GanttColumn> = { progress: PROGRESS_COLUMN, float: FLOAT_COLUMN, resources: RESOURCES_COLUMN };

function savedColumns(): Set<OptionalColumn> {
  try {
    const raw = JSON.parse(localStorage.getItem(COLUMNS_KEY) ?? "null") as unknown;
    if (Array.isArray(raw)) return new Set(raw.filter((k): k is OptionalColumn => ["progress", "float", "resources", "predecessors"].includes(k)));
  } catch {
    // Private mode or a bad value: fall back to the default columns.
  }
  return new Set(DEFAULT_OPTIONAL);
}

/** Microsoft Project's columns, with the optional ones the person picked after them. */
function columnsFor(chosen: ReadonlySet<OptionalColumn>): GanttColumn[] {
  const base = DEFAULT_COLUMNS.filter((c) => c.key !== "predecessors" || chosen.has("predecessors"));
  return [...base, ...(["progress", "float", "resources"] as const).filter((k) => chosen.has(k)).map((k) => EXTRA[k])];
}

/** The critical rows and the phases they sit in, for the "Critical only" view. */
function criticalIds(rows: GanttRow[]): Set<string> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const keep = new Set<string>();
  for (const row of rows) {
    if (!row.critical) continue;
    for (let at: GanttRow | undefined = row; at && !keep.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) keep.add(at.id);
  }
  return keep;
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function OutOfStep({ schedule, canEdit, rescheduling, onReschedule }: { schedule: ProgrammeSchedule; canEdit: boolean; rescheduling: boolean; onReschedule(): void }) {
  const count = schedule.outOfStep.length;
  if (count === 0) return null;
  const names = schedule.outOfStep.slice(0, 3).map((a) => a.name).join(", ");
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3D9A8] bg-[#FFF8EB] px-3 py-2 text-sm text-black-500">
      <p>
        {count} {count === 1 ? "activity no longer follows" : "activities no longer follow"} its links or pinned date ({names}
        {count > 3 ? ` and ${count - 3} more` : ""}).
        {canEdit ? " Reschedule to move them where the links put them." : " A schedule manager can reschedule them."}
      </p>
      {canEdit ? (
        <Button size="md" variant="secondary" loading={rescheduling} onClick={onReschedule}>
          Reschedule
        </Button>
      ) : null}
    </div>
  );
}

export interface ScheduleEditor {
  move(id: string, start: string): void;
  resize(id: string, finish: string): void;
  link(request: GanttLinkRequest): void;
  unlink(request: { predecessorId: string; successorId: string }): void;
  editCell(id: string, key: GanttCellKey, value: string): void;
  unpin(id: string): void;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  unpinning: boolean;
}

interface ScheduleChartProps {
  rows: GanttRow[];
  schedule: ProgrammeSchedule | undefined;
  canEdit: boolean;
  editor: ScheduleEditor;
  reschedule: { run(): void; pending: boolean };
  preview?: (change: GanttChange) => GanttPreview | null;
  storyFor(id: string): { name: string; story: TaskStory } | null;
  onAddTask?(afterId: string | null): void;
  onOpen(id: string): void;
}

/**
 * The programme chart in its frame: the controls, a notice when saved dates
 * no longer follow their links, the legend, the chart, and the panel that
 * says why the selected task is where it is. Editing is wired only for
 * schedule managers.
 */
export function ScheduleChart({ rows, schedule, canEdit, editor, reschedule, preview, storyFor, onAddTask, onOpen }: ScheduleChartProps) {
  const gantt = useRef<GanttHandle>(null);
  const [view, setView] = useState<ChartView>(() => ({
    zoom: "week", criticalOnly: false, allLinks: false, showFloat: true, showBaseline: true, columns: savedColumns(),
  }));
  const [selected, setSelected] = useState<string | null>(null);
  const today = localToday();
  const visibleIds = view.criticalOnly ? criticalIds(rows) : null;
  const story = selected ? storyFor(selected) : null;

  function toggleColumn(key: OptionalColumn) {
    const next = new Set(view.columns);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setView({ ...view, columns: next });
    try {
      localStorage.setItem(COLUMNS_KEY, JSON.stringify([...next]));
    } catch {
      // The choice still holds for this visit.
    }
  }

  return (
    <div className="bp-gantt-frame border-[0.5px] border-border bg-white">
      <ScheduleChartToolbar
        view={view}
        onView={(patch) => setView((v) => ({ ...v, ...patch }))}
        onToggleColumn={toggleColumn}
        onToday={() => gantt.current?.scrollToDate(today)}
        edit={canEdit ? <EditButtons undo={editor.undo} redo={editor.redo} canUndo={editor.canUndo} canRedo={editor.canRedo} onAdd={onAddTask ? () => onAddTask(selected) : undefined} /> : null}
      />
      {schedule ? <OutOfStep schedule={schedule} canEdit={canEdit} rescheduling={reschedule.pending} onReschedule={reschedule.run} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <p className="text-sm text-grey-450">
          {canEdit
            ? "Click a bar to see why it is there. Drag a bar to move it, drag its right end to change its length, and drag from a dot onto another bar to link them."
            : "Click a bar to see why it is there. Red bars drive the finish: any slip there moves it."}
        </p>
        <ScheduleLegend />
      </div>
      <div>
        <Gantt
          ref={gantt}
          rows={rows}
          visibleIds={visibleIds}
          calendar={schedule?.calendar ?? DEFAULT_CALENDAR}
          zoom={view.zoom}
          today={today}
          columns={columnsFor(view.columns)}
          showFloat={view.showFloat}
          showBaseline={view.showBaseline}
          links={view.allLinks ? "all" : "selected"}
          readOnly={!canEdit}
          height={story ? "min(46dvh, 500px)" : "min(72dvh, 760px)"}
          selectedId={selected}
          onSelect={setSelected}
          onMove={editor.move}
          onResize={editor.resize}
          onLink={editor.link}
          onUnlink={editor.unlink}
          onEditCell={editor.editCell}
          onOpen={onOpen}
          preview={canEdit ? preview : undefined}
          label="Programme of work"
        />
        {selected && story ? (
          <ScheduleTaskPanel
            name={story.name}
            story={story.story}
            canEdit={canEdit}
            unpinning={editor.unpinning}
            onUnpin={() => editor.unpin(selected)}
            onOpen={() => onOpen(selected)}
            onClose={() => setSelected(null)}
          />
        ) : null}
      </div>
    </div>
  );
}

ScheduleChart.displayName = "ScheduleChart";
