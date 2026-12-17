import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyLogCoverage, type CoverageDeps } from "./coverage.ts";

const deps = (start: string | null, logs: string[], now: string): CoverageDeps => ({
  repository: { listByProjectInRange: async () => logs.map((log_date) => ({ log_date, voided_at: null })) } as never,
  projectDates: async () => ({ start_date: start, working_days: [1, 2, 3, 4, 5], holidays: [] }),
  now: () => new Date(`${now}T15:00:00.000Z`),
});

test("today counts once it is logged, even before the works start date", async () => {
  // Thursday 17 December 2026, works start a week later, first log today.
  const c = await dailyLogCoverage(deps("2026-12-24", ["2026-12-17"], "2026-12-17"), "p");
  assert.equal(`${c.daysLogged} of ${c.workingDays}`, "1 of 1");
  assert.equal(c.daysMissed, 0);
});

test("an unlogged today is not missed yet", async () => {
  const c = await dailyLogCoverage(deps("2026-12-14", ["2026-12-14", "2026-12-15"], "2026-12-17"), "p");
  assert.equal(`${c.daysLogged} of ${c.workingDays}`, "2 of 3");
  assert.deepEqual(c.missedDates, ["2026-12-16"]);
});
