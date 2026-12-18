import type { ReactNode } from "react";
import type { IsoDate, Link, LinkType, WorkingCalendar } from "../engine/types.ts";

export type GanttZoom = "day" | "week" | "month" | "fit";
/** A group is a heading over other rows, with no dates or bar of its own. */
export type GanttRowKind = "task" | "summary" | "milestone" | "group";

/**
 * Something drawn on a row besides its bar. A deadline is a date the task
 * should finish by (a down arrow, red when the bar finishes after it). A
 * period is a stretch of days, such as a delay, drawn as a hatched band.
 */
export type GanttMarker =
  | { kind: "deadline"; date: IsoDate; label: string; missed?: boolean }
  | { kind: "period"; start: IsoDate; finish: IsoDate; label: string };

/** A small icon in the Indicators column, with the sentence it stands for. */
export interface GanttIndicator {
  icon: "pin" | "started" | "delay" | "deadline" | "warning" | "done";
  label: string;
  tone?: "default" | "danger" | "warning";
}

/** One line of the chart. Dates are whole days, both ends included. */
export interface GanttRow {
  id: string;
  parentId?: string | null;
  name: string;
  kind: GanttRowKind;
  start: IsoDate;
  finish: IsoDate;
  /** Working days, shown in the Duration column. */
  duration: number;
  /** 0 to 100. */
  progress?: number;
  critical?: boolean;
  /** Where the task was first planned, drawn as a thin bar under it. */
  baselineStart?: IsoDate | null;
  baselineFinish?: IsoDate | null;
  /** The latest the task can finish without moving the project finish; float is drawn up to here. */
  lateFinish?: IsoDate | null;
  totalFloat?: number | null;
  /** The tasks this one waits on. */
  links?: readonly Link[];
  /** "muted" draws a pale bar, for rows such as delays that are shown but not scheduled. */
  tone?: "default" | "muted";
  /** No dragging, resizing, linking or editing on this row. */
  locked?: boolean;
  /** The start is fixed (work has begun): the bar cannot be moved, only lengthened or shortened. */
  fixedStart?: boolean;
  markers?: readonly GanttMarker[];
  indicators?: readonly GanttIndicator[];
  /** Who does the work, for the Resource Names column. */
  resources?: string | null;
}

export type GanttCellKey = "name" | "duration" | "start" | "finish" | "predecessors";

export interface GanttLinkRequest {
  predecessorId: string;
  successorId: string;
  type: LinkType;
}

export interface GanttColumn {
  key: string;
  header: string;
  width: number;
  align?: "left" | "right" | "center";
  /** A column with an edit key can be changed in place by double-clicking it. */
  edit?: GanttCellKey;
  /** The text to edit, when it is not what the cell shows. */
  editValue?: (row: GanttRow, ctx: GanttCellContext) => string;
  render: (row: GanttRow, ctx: GanttCellContext) => ReactNode;
}

export interface GanttCellContext {
  /** The row number shown in the first column, which the Predecessors column refers to. */
  rowNumber: (id: string) => number | undefined;
  level: number;
}

/** A change being dragged, before it is let go. */
export interface GanttChange {
  id: string;
  start?: IsoDate;
  finish?: IsoDate;
}

/** Where a change would put other rows, and a short note on its effect, shown while dragging. */
export interface GanttPreview {
  rows: ReadonlyMap<string, { start: IsoDate; finish: IsoDate }>;
  note?: string;
  tone?: "default" | "danger" | "good";
}

/** Moves the view without changing what is selected. */
export interface GanttHandle {
  scrollToDate(date: IsoDate): void;
  scrollToRow(id: string): void;
}

export interface GanttProps {
  rows: readonly GanttRow[];
  calendar: WorkingCalendar;
  zoom?: GanttZoom;
  /** Draws a line at this date. */
  today?: IsoDate | null;
  columns?: readonly GanttColumn[];
  /** Draws each task's float up to its late finish. */
  showFloat?: boolean;
  showBaseline?: boolean;
  /** "all" draws every link; "selected" draws only the links of the selected row, and of critical rows when none is selected. */
  links?: "all" | "selected";
  readOnly?: boolean;
  /** CSS height of the whole chart; it scrolls inside. */
  height?: number | string;
  selectedId?: string | null;
  onSelect?(id: string | null): void;
  /** A bar was dragged to start on this date. */
  onMove?(id: string, start: IsoDate): void;
  /** A bar's end was dragged to finish on this date. */
  onResize?(id: string, finish: IsoDate): void;
  onLink?(link: GanttLinkRequest): void;
  onUnlink?(link: { predecessorId: string; successorId: string }): void;
  onEditCell?(id: string, key: GanttCellKey, value: string): void;
  /** Double-click on a bar, to open the task's details. */
  onOpen?(id: string): void;
  /** Works out what a drag would do to other rows, drawn as outlines until it is let go. */
  preview?(change: GanttChange): GanttPreview | null;
  /**
   * Show only these rows (a filter). Row numbers stay those of the full list,
   * as Microsoft Project keeps task IDs when a filter is on.
   */
  visibleIds?: ReadonlySet<string> | null;
  /** Accessible name of the chart. */
  label?: string;
}
