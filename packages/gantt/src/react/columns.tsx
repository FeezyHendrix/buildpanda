import { formatPredecessors } from "../engine/predecessors.ts";
import { days, shortDate } from "./format.ts";
import { Indicators } from "./indicators.tsx";
import type { GanttColumn } from "./types.ts";

/** Working days the task can slip before the project finish moves (total float, or total slack). */
export const FLOAT_COLUMN: GanttColumn = {
  key: "float", header: "Total Float", width: 84, align: "right",
  render: (row) => (row.totalFloat === null || row.totalFloat === undefined || row.kind === "summary" ? "" : days(row.totalFloat)),
};

export const PROGRESS_COLUMN: GanttColumn = {
  key: "progress", header: "% Complete", width: 92, align: "right",
  render: (row) => (row.progress === undefined ? "" : `${Math.round(row.progress)}%`),
};

export const RESOURCES_COLUMN: GanttColumn = {
  key: "resources", header: "Resource Names", width: 130,
  render: (row) => row.resources ?? "",
};

/** The icons before the task number: pinned, started, delayed, late. */
export const INDICATORS_COLUMN: GanttColumn = {
  key: "indicators", header: "", width: 34, align: "center",
  render: (row) => <Indicators items={row.indicators ?? []} />,
};

/** The columns Microsoft Project's Gantt Chart view opens with. Add the columns above for more. */
export const DEFAULT_COLUMNS: readonly GanttColumn[] = [
  INDICATORS_COLUMN,
  { key: "number", header: "#", width: 36, align: "right", render: (_row, ctx) => ctx.rowNumber(_row.id) },
  { key: "name", header: "Task Name", width: 184, edit: "name", render: (row) => row.name },
  {
    key: "duration", header: "Duration", width: 74, align: "right", edit: "duration",
    editValue: (row) => String(row.duration),
    render: (row) => (row.kind === "group" ? "" : days(row.duration)),
  },
  { key: "start", header: "Start", width: 106, edit: "start", editValue: (row) => row.start, render: (row) => (row.kind === "group" ? "" : shortDate(row.start)) },
  { key: "finish", header: "Finish", width: 106, edit: "finish", editValue: (row) => row.finish, render: (row) => (row.kind === "group" ? "" : shortDate(row.finish)) },
  {
    key: "predecessors", header: "Predecessors", width: 96, edit: "predecessors",
    editValue: (row, ctx) => formatPredecessors(row.links ?? [], ctx.rowNumber),
    render: (row, ctx) => formatPredecessors(row.links ?? [], ctx.rowNumber),
  },
];
