import type { ReactNode } from "react";
import { Check, Columns3, Hourglass, Pin, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import type { GanttZoom } from "@buildpanda/gantt/react";
import { Button } from "@/components/atoms/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/atoms/dropdown-menu";
import { ToggleSwitch } from "@/components/atoms/toggle-switch";
import { FilterTabs } from "@/components/molecules/filter-tabs";

export const ZOOM_ITEMS = [
  { value: "day", label: "Days" },
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
  { value: "fit", label: "Whole job" },
] as const;

/** Columns a person can add to the table; the rest are always there. */
export const OPTIONAL_COLUMNS = [
  { key: "progress", label: "% Complete" },
  { key: "float", label: "Total float (room to slip)" },
  { key: "resources", label: "Resource names" },
  { key: "predecessors", label: "Predecessors" },
] as const;
export type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number]["key"];

export interface ChartView {
  zoom: GanttZoom;
  criticalOnly: boolean;
  allLinks: boolean;
  showFloat: boolean;
  showBaseline: boolean;
  columns: ReadonlySet<OptionalColumn>;
}

function Switch({ label, title, checked, onChange }: { label: string; title?: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-black-500" title={title}>
      <ToggleSwitch size="sm" checked={checked} onChange={onChange} ariaLabel={label} />
      {label}
    </label>
  );
}

function ColumnsMenu({ columns, onToggle }: { columns: ReadonlySet<OptionalColumn>; onToggle(key: OptionalColumn): void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="md" variant="ghost" aria-label="Choose columns" />}>
        <Columns3 className="size-4" strokeWidth={1.5} />
        Columns
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {OPTIONAL_COLUMNS.map((column) => (
          <DropdownMenuItem key={column.key} onSelect={() => onToggle(column.key)}>
            <Check className={columns.has(column.key) ? "size-4" : "size-4 opacity-0"} strokeWidth={1.75} aria-hidden="true" />
            {column.label}
            <span className="sr-only">{columns.has(column.key) ? ", shown" : ", hidden"}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ToolbarProps {
  view: ChartView;
  onView(patch: Partial<ChartView>): void;
  onToggleColumn(key: OptionalColumn): void;
  onToday(): void;
  edit: ReactNode;
}

/** The controls over the chart: time scale, what to show, the columns, and the editing buttons when allowed. */
export function ScheduleChartToolbar({ view, onView, onToggleColumn, onToday, edit }: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#EEEEEE] px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterTabs items={ZOOM_ITEMS} value={view.zoom} onChange={(zoom) => onView({ zoom })} ariaLabel="Time scale" />
        <Button size="md" variant="secondary" onClick={onToday}>
          Today
        </Button>
        <Switch label="Critical only" title="Show only the work that drives the finish" checked={view.criticalOnly} onChange={(criticalOnly) => onView({ criticalOnly })} />
        <Switch label="All links" title="Off: only the selected task's links, or the critical path's" checked={view.allLinks} onChange={(allLinks) => onView({ allLinks })} />
        <Switch label="Room to slip" title="Total float: how far each task can slip before the finish moves" checked={view.showFloat} onChange={(showFloat) => onView({ showFloat })} />
        <Switch label="Baseline" title="Where each task was first planned" checked={view.showBaseline} onChange={(showBaseline) => onView({ showBaseline })} />
        <ColumnsMenu columns={view.columns} onToggle={onToggleColumn} />
      </div>
      {edit}
    </div>
  );
}

/** Undo, redo and add, for people who may change the programme. */
export function EditButtons({ undo, redo, canUndo, canRedo, onAdd }: { undo(): void; redo(): void; canUndo: boolean; canRedo: boolean; onAdd?(): void }) {
  return (
    <div className="flex items-center gap-2">
      <Button size="md" variant="ghost" onClick={undo} disabled={!canUndo} aria-label="Undo">
        <Undo2 className="size-4" strokeWidth={1.5} />
      </Button>
      <Button size="md" variant="ghost" onClick={redo} disabled={!canRedo} aria-label="Redo">
        <Redo2 className="size-4" strokeWidth={1.5} />
      </Button>
      {onAdd ? (
        <Button size="md" variant="secondary" onClick={onAdd}>
          Add task
        </Button>
      ) : null}
    </div>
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

/** What each mark on the chart means; shape as well as colour, so it reads without colour. */
export function ScheduleLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-grey-450" aria-label="Chart legend">
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-bar)]" />} label="Task" />
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-critical)]" />} label="Drives the finish" />
      <LegendItem swatch={<span className="h-1.5 w-4 bg-[var(--bpg-summary)]" />} label="Phase" />
      <LegendItem swatch={<span className="size-2.5 rotate-45 bg-[var(--bpg-milestone)]" />} label="Milestone" />
      <LegendItem swatch={<span className="h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-[var(--bpg-deadline)]" />} label="Key date" />
      <LegendItem swatch={<span className="h-1 w-4 bg-[var(--bpg-baseline)]" />} label="Baseline" />
      <LegendItem swatch={<span className="h-0.5 w-4 bg-[var(--bpg-float)]" />} label="Room to slip" />
      <LegendItem swatch={<span className="flex h-2.5 w-4 items-center rounded-[2px] bg-[var(--bpg-bar)]"><span className="h-1 w-2 bg-[var(--bpg-progress)]" /></span>} label="Progress" />
      <LegendItem swatch={<span className="h-2.5 w-4 rounded-[2px] border border-dashed border-[var(--bpg-muted-edge)] bg-[var(--bpg-muted-bar)]" />} label="Delay" />
      <LegendItem swatch={<Pin className="size-3.5" strokeWidth={1.5} aria-hidden="true" />} label="Pinned date" />
      <LegendItem swatch={<Hourglass className="size-3.5 text-[#b25e09]" strokeWidth={1.5} aria-hidden="true" />} label="Time lost" />
      <LegendItem swatch={<TriangleAlert className="size-3.5 text-[#c72525]" strokeWidth={1.5} aria-hidden="true" />} label="Out of order or late" />
    </div>
  );
}
