import type { ReactNode } from "react";
import type { IsoDate, Link, LinkType, WorkingCalendar } from "../engine/types.ts";

export type GanttZoom = "day" | "week" | "month";
export type GanttRowKind = "task" | "summary" | "milestone";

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
  /** Accessible name of the chart. */
  label?: string;
}
