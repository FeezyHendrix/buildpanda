import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronDown, Hourglass, Pin, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import type { GanttZoom } from "@buildpanda/gantt/react";
import { Button } from "@/components/atoms/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/atoms/dropdown-menu";
import { FilterTabs } from "@/components/molecules/filter-tabs";

export const ZOOM_ITEMS = [
  { value: "day", label: "Days" },
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
  { value: "fit", label: "Whole job" },
] as const;

/** Columns a person can add to the table; the rest are always there. */
export const OPTIONAL_COLUMNS = [
  { key: "predecessors", label: "Predecessors" },
  { key: "progress", label: "% Complete" },
  { key: "float", label: "Total float" },
  { key: "resources", label: "Resource names" },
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

type ViewSwitch = "criticalOnly" | "allLinks" | "showFloat" | "showBaseline";
const VIEW_SWITCHES: { key: ViewSwitch; label: string }[] = [
  { key: "allLinks", label: "Links between tasks" },
  { key: "criticalOnly", label: "Critical path only" },
  { key: "showFloat", label: "Room to slip" },
  { key: "showBaseline", label: "Baseline" },
];

/** Everything that changes what the chart shows, in one menu, so the toolbar stays one row. */
function ViewMenu({ view, onView, onToggleColumn }: Omit<ToolbarProps, "onToday" | "edit">) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="md" variant="ghost" />}>
        View
        <ChevronDown className="size-4" strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="gap-0">
        <DropdownMenuLabel>Show</DropdownMenuLabel>
        {VIEW_SWITCHES.map((item) => (
          <DropdownMenuCheckboxItem key={item.key} checked={view[item.key]} onCheckedChange={(on) => onView({ [item.key]: on })}>
            {item.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Columns</DropdownMenuLabel>
        {OPTIONAL_COLUMNS.map((column) => (
          <DropdownMenuCheckboxItem key={column.key} checked={view.columns.has(column.key)} onCheckedChange={() => onToggleColumn(column.key)}>
            {column.label}
          </DropdownMenuCheckboxItem>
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

/** The one row over the chart: time scale, Today, the View menu, the key, and the editing buttons when allowed. */
export function ScheduleChartToolbar({ view, onView, onToggleColumn, onToday, edit }: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#EEEEEE] px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <FilterTabs items={ZOOM_ITEMS} value={view.zoom} onChange={(zoom) => onView({ zoom })} ariaLabel="Time scale" />
        <Button size="md" variant="secondary" onClick={onToday}>
          Today
        </Button>
        <ViewMenu view={view} onView={onView} onToggleColumn={onToggleColumn} />
        <ScheduleKey />
      </div>
      {edit}
    </div>
  );
}

/** Undo, redo and add, for people who may change the programme. */
export function EditButtons({ undo, redo, canUndo, canRedo, onAdd }: { undo(): void; redo(): void; canUndo: boolean; canRedo: boolean; onAdd?(): void }) {
  return (
    <div className="flex items-center gap-1">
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

const KEY_ITEMS: { swatch: ReactNode; label: string }[] = [
  { swatch: <span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-bar)]" />, label: "Task" },
  { swatch: <span className="h-2.5 w-4 rounded-[2px] bg-[var(--bpg-critical)]" />, label: "Drives the finish (critical)" },
  { swatch: <span className="h-1.5 w-4 bg-[var(--bpg-summary)]" />, label: "Phase" },
  { swatch: <span className="size-2.5 rotate-45 bg-[var(--bpg-milestone)]" />, label: "Milestone" },
  { swatch: <span className="h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-[var(--bpg-deadline)]" />, label: "Key date" },
  { swatch: <span className="h-1 w-4 bg-[var(--bpg-baseline)]" />, label: "Baseline" },
  { swatch: <span className="h-0.5 w-4 bg-[var(--bpg-float)]" />, label: "Room to slip" },
  { swatch: <span className="flex h-2.5 w-4 items-center rounded-[2px] bg-[var(--bpg-bar)]"><span className="h-1 w-2 bg-[var(--bpg-progress)]" /></span>, label: "Progress" },
  { swatch: <span className="h-2.5 w-4 rounded-[2px] border border-dashed border-[var(--bpg-muted-edge)] bg-[var(--bpg-muted-bar)]" />, label: "Delay" },
  { swatch: <Pin className="size-3.5" strokeWidth={1.5} aria-hidden="true" />, label: "Pinned date" },
  { swatch: <Hourglass className="size-3.5 text-[#b25e09]" strokeWidth={1.5} aria-hidden="true" />, label: "Time lost" },
  { swatch: <TriangleAlert className="size-3.5 text-[#c72525]" strokeWidth={1.5} aria-hidden="true" />, label: "Out of order or late" },
];

/** What each mark on the chart means, behind a button; shape as well as colour, so it reads without colour. */
function ScheduleKey() {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Button size="md" variant="ghost" />}>Key</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={6} className="z-50">
          <Popover.Popup className="bp-gantt-key w-64 border border-[#EBEBEB] bg-white p-3 shadow-xl outline-none">
            <ul className="flex flex-col gap-1.5 text-sm text-black-500" aria-label="Chart key">
              {KEY_ITEMS.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5">
                  <span className="flex w-4 justify-center">{item.swatch}</span>
                  {item.label}
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-[#EEEEEE] pt-2 text-sm leading-snug text-grey-450">
              Click a bar to see why it is there. Editors can drag a bar to move it, drag its end to change its length, and drag from a dot onto another bar to link them.
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
