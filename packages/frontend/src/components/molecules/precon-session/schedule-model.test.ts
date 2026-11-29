import assert from "node:assert/strict";
import { test } from "node:test";
import type { PreconBoqRow, PreconGeometry } from "../../../api/precon.ts";
import { buildSchedule } from "./schedule-model.ts";

const row = (id: string, patch: Partial<PreconBoqRow>): PreconBoqRow =>
  ({ id, rowType: "item", status: "verified", elementGroup: "Kitchen cabinets", qty: 1, unit: "nr", amount: null, ...patch }) as PreconBoqRow;
const shape = (rowId: string, sheetId: string): PreconGeometry => ({ rowId, sheetId }) as PreconGeometry;

test("measurements group by the name the person gave, in the order they were added", () => {
  const schedule = buildSchedule(
    [
      row("h", { rowType: "heading" }),
      row("a", { qty: 7.76, unit: "m", amount: 190120 }),
      row("b", { elementGroup: "Worktops", qty: 4.66, unit: "m2", amount: 848120 }),
      row("c", { qty: 0.1, unit: "m" }),
      row("d", { elementGroup: "  ", qty: 2, unit: "nr" }),
      row("e", { elementGroup: "Worktops", qty: 2.21, unit: "m2", status: "rejected", amount: 402220 }),
      row("n", { rowType: "spec_note" }),
    ],
    [shape("a", "s1"), shape("a", "s2"), shape("b", "s1")],
  );
  assert.deepEqual(schedule.groups.map((g) => [g.name, g.rows.map((r) => r.id)]), [
    ["Kitchen cabinets", ["a", "c"]],
    ["Worktops", ["b"]],
    ["Not grouped", ["d"]],
  ]);
  // sums stay at two decimals: 7.76 + 0.1 is 7.86, not 7.859999…
  assert.deepEqual(schedule.groups[0]!.quantities, { m: 7.86 });
  assert.equal(schedule.groups[0]!.amount, 190120);
  assert.equal(schedule.groups[2]!.amount, null, "an unpriced group has no amount, not zero");
  assert.deepEqual([schedule.rowCount, schedule.pricedCount, schedule.untracedCount], [4, 2, 2]);
  assert.equal(schedule.sheetByRow.get("a"), "s1", "a row opens the first sheet it was drawn on");
});

test("an empty take-off is an empty schedule", () => {
  assert.deepEqual(buildSchedule([], []).groups, []);
});
