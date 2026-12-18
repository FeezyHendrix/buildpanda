import assert from "node:assert/strict";
import { test } from "node:test";
import type { Activity, KeyDate } from "@/lib/project-types";
import { buildScheduleRows } from "./schedule-gantt-data";

const activity = (id: string, patch: Partial<Activity>): Activity =>
  ({
    id, name: id, phaseId: null, parentActivityId: null, isMilestone: false, plannedStartAt: "2026-01-05T00:00:00Z", plannedEndAt: "2026-01-09T00:00:00Z",
    durationWorkingDays: 5, percentComplete: 0, predecessors: [], delays: [], actualStartAt: null, actualEndAt: null,
    baselineStartAt: null, baselineEndAt: null, assigneeName: null, status: "Planned", ...patch,
  }) as Activity;
const keyDate = (patch: Partial<KeyDate>): KeyDate =>
  ({ id: "kd", label: "Handover", targetDate: "2026-01-09", actualDate: null, status: "Upcoming", linkedActivityId: null, isContractual: false, ...patch }) as KeyDate;

test("a phase with a summary activity of the same name shows once, with the phase's work under it", () => {
  const { rows } = buildScheduleRows(
    [activity("Substructure", { phaseId: "ph1" }), activity("Blinding", { phaseId: "ph1", parentActivityId: "Substructure" }), activity("Slab", { phaseId: "ph1" })],
    undefined, [{ id: "ph1", name: "Substructure" }], [], [],
  );
  assert.deepEqual(rows.map((r) => [r.name, r.parentId ?? null]), [["Substructure", null], ["Blinding", "Substructure"], ["Slab", "Substructure"]]);
});

test("a key date sits on the activity it names, flagged when the plan finishes after it; unmatched ones come last", () => {
  const { rows } = buildScheduleRows(
    [activity("Handover", { isMilestone: true, plannedStartAt: "2026-01-14T00:00:00Z", plannedEndAt: "2026-01-14T00:00:00Z" })],
    undefined, [], [], [keyDate({}), keyDate({ id: "kd2", label: "Roof on", targetDate: "2026-01-20" })],
  );
  const handover = rows.find((r) => r.id === "Handover")!;
  assert.equal(handover.markers?.[0]?.kind, "deadline");
  assert.equal(handover.markers?.[0]?.kind === "deadline" && handover.markers[0].missed, true);
  assert.equal(handover.indicators?.[0]?.icon, "deadline");
  assert.deepEqual(rows.slice(-2).map((r) => [r.kind, r.name]), [["group", "Key dates not linked to an activity"], ["milestone", "Roof on"]]);
});

test("delays are drawn on their activity's row, not as rows of their own", () => {
  const delay = { id: "d1", reasonName: "Rain", startedAt: "2026-01-06T00:00:00Z", endedAt: "2026-01-08T00:00:00Z", daysLost: 2, resolvedAt: "2026-01-08T00:00:00Z", costImpact: 0 };
  const { rows } = buildScheduleRows([activity("Dig", { delays: [delay as never] })], undefined, [], [], []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.markers?.[0]?.kind, "period");
});
