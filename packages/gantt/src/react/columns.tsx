import { formatPredecessors } from "../engine/predecessors.ts";
import { days, shortDate } from "./format.ts";
import type { GanttColumn } from "./types.ts";

export const FLOAT_COLUMN: GanttColumn = {
  key: "float", header: "Total Float", width: 80, align: "right",
  render: (row) => (row.totalFloat === null || row.totalFloat === undefined ? "" : days(row.totalFloat)),
};

/** The columns Microsoft Project's Gantt Chart view opens with. Add FLOAT_COLUMN for total float. */
export const DEFAULT_COLUMNS: readonly GanttColumn[] = [
  { key: "number", header: "#", width: 36, align: "right", render: (_row, ctx) => ctx.rowNumber(_row.id) },
  { key: "name", header: "Task Name", width: 200, edit: "name", render: (row) => row.name },
  {
    key: "duration", header: "Duration", width: 78, align: "right", edit: "duration",
    editValue: (row) => String(row.duration),
    render: (row) => days(row.duration),
  },
  { key: "start", header: "Start", width: 106, edit: "start", editValue: (row) => row.start, render: (row) => shortDate(row.start) },
  { key: "finish", header: "Finish", width: 106, edit: "finish", editValue: (row) => row.finish, render: (row) => shortDate(row.finish) },
  {
    key: "predecessors", header: "Predecessors", width: 100, edit: "predecessors",
    editValue: (row, ctx) => formatPredecessors(row.links ?? [], ctx.rowNumber),
    render: (row, ctx) => formatPredecessors(row.links ?? [], ctx.rowNumber),
  },
];
