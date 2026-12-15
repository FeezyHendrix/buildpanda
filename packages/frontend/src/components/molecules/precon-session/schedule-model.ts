import type { PreconBoqRow, PreconGeometry } from "../../../api/precon.ts";

export interface ScheduleGroup {
  name: string;
  rows: PreconBoqRow[];
  /** Sum of the priced rows; null when none of them has an amount yet. */
  amount: number | null;
  /** One figure per unit, e.g. { m: 7.76, m2: 2.21 }. */
  quantities: Record<string, number>;
}

export interface Schedule {
  groups: ScheduleGroup[];
  rowCount: number;
  pricedCount: number;
  /** Rows typed in with no shape on a drawing behind them. */
  untracedCount: number;
  /** The sheet each row was first drawn on, so picking a row can open it. */
  sheetByRow: Map<string, string>;
}

const UNGROUPED = "Not grouped";

/**
 * The take-off as a schedule: one line per measurement, grouped the way the
 * person named them. Headings, notes and rejected lines are not quantities and
 * stay out. Groups keep the order their first line was added in.
 */
export function buildSchedule(rows: PreconBoqRow[], geometries: PreconGeometry[]): Schedule {
  const sheetByRow = new Map<string, string>();
  for (const g of geometries) if (!sheetByRow.has(g.rowId)) sheetByRow.set(g.rowId, g.sheetId);

  const byName = new Map<string, ScheduleGroup>();
  let rowCount = 0;
  let pricedCount = 0;
  let untracedCount = 0;
  for (const row of rows) {
    if ((row.rowType !== "item" && row.rowType !== "provisional_sum") || row.status === "rejected") continue;
    const name = row.elementGroup?.trim() || UNGROUPED;
    let group = byName.get(name);
    if (!group) {
      group = { name, rows: [], amount: null, quantities: {} };
      byName.set(name, group);
    }
    group.rows.push(row);
    rowCount += 1;
    if (!sheetByRow.has(row.id)) untracedCount += 1;
    if (row.amount !== null) {
      pricedCount += 1;
      group.amount = (group.amount ?? 0) + row.amount;
    }
    if (row.qty !== null && row.unit) {
      // two decimals is what the server stores; summing must not drift past it
      group.quantities[row.unit] = Math.round(((group.quantities[row.unit] ?? 0) + row.qty) * 100) / 100;
    }
  }
  return { groups: [...byName.values()], rowCount, pricedCount, untracedCount, sheetByRow };
}
