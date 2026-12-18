import type { GanttRow } from "./types.ts";

export interface TreeLine {
  row: GanttRow;
  level: number;
  /** Fixed for the life of the list, like Microsoft Project's ID column; collapsing does not renumber. */
  number: number;
  hasChildren: boolean;
}

/** Rows in outline order (each summary followed by what is under it), numbered from 1. */
export function outline(rows: readonly GanttRow[]): TreeLine[] {
  const ids = new Set(rows.map((r) => r.id));
  const children = new Map<string, GanttRow[]>();
  const roots: GanttRow[] = [];
  for (const row of rows) {
    const parent = row.parentId && ids.has(row.parentId) && row.parentId !== row.id ? row.parentId : null;
    if (parent) children.set(parent, [...(children.get(parent) ?? []), row]);
    else roots.push(row);
  }
  const lines: TreeLine[] = [];
  const seen = new Set<string>();
  const walk = (row: GanttRow, level: number) => {
    if (seen.has(row.id)) return; // a parent loop would otherwise never end
    seen.add(row.id);
    const kids = children.get(row.id) ?? [];
    lines.push({ row, level, number: lines.length + 1, hasChildren: kids.length > 0 });
    for (const kid of kids) walk(kid, level + 1);
  };
  for (const root of roots) walk(root, 0);
  for (const row of rows) walk(row, 0); // rows caught in a parent loop still show
  return lines;
}

/** The lines left showing when these summaries are collapsed. */
export function visibleLines(lines: readonly TreeLine[], collapsed: ReadonlySet<string>): TreeLine[] {
  const out: TreeLine[] = [];
  let hiddenBelow: number | null = null;
  for (const line of lines) {
    if (hiddenBelow !== null && line.level > hiddenBelow) continue;
    hiddenBelow = null;
    out.push(line);
    if (line.hasChildren && collapsed.has(line.row.id)) hiddenBelow = line.level;
  }
  return out;
}

/** Each row's number in the first column, as the Predecessors column refers to it. */
export function rowNumbers(rows: readonly GanttRow[]): Map<string, number> {
  return new Map(outline(rows).map((line) => [line.row.id, line.number]));
}
