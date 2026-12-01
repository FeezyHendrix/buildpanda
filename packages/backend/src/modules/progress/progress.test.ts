import { test } from "node:test";
import assert from "node:assert/strict";
import { endOfPreviousMonth, progressFigures, progressService } from "./service.ts";
import type { ProgressRepository } from "./repository.ts";
import type { ProgressSnapshotRow, ProgressStage } from "./types.ts";

const stage = (over: Partial<ProgressStage>): ProgressStage => ({ status: "InProgress", progressPercent: 0, value: 0, startDate: null, endDate: null, ...over });

test("weights by contract value when every stage has one", () => {
  const figures = progressFigures([stage({ value: 900, progressPercent: 100 }), stage({ value: 100, progressPercent: 0 })], "2026-12-01");
  assert.equal(figures.basis, "value");
  assert.equal(figures.percent, 90);
});

test("falls back to duration, then to an equal count", () => {
  const dated = [stage({ startDate: "2026-01-01", endDate: "2026-01-30", progressPercent: 100 }), stage({ startDate: "2026-02-01", endDate: "2026-02-10", progressPercent: 0 })];
  assert.deepEqual([progressFigures(dated, "2026-12-01").basis, progressFigures(dated, "2026-12-01").percent], ["duration", 75]);
  const bare = [stage({ progressPercent: 100 }), stage({ progressPercent: 0 })];
  assert.deepEqual([progressFigures(bare, "2026-12-01").basis, progressFigures(bare, "2026-12-01").percent], ["count", 50]);
});

test("a Done stage counts as complete and the plan follows the dates", () => {
  const figures = progressFigures([stage({ status: "Done", progressPercent: 40, startDate: "2026-11-01", endDate: "2026-11-10" }), stage({ startDate: "2026-12-01", endDate: "2026-12-10" })], "2026-12-05");
  assert.equal(figures.percent, 50);
  assert.equal(figures.plannedPercent, 75);
  assert.equal(progressFigures([stage({ progressPercent: 10 })], "2026-12-05").plannedPercent, null);
});

test("compares with the last reading of the previous month", async () => {
  assert.equal(endOfPreviousMonth("2026-12-01"), "2026-11-30");
  assert.equal(endOfPreviousMonth("2026-01-15"), "2025-12-31");
  const rows: ProgressSnapshotRow[] = [{ id: "a", project_id: "p", recorded_on: "2026-11-20", percent: 30, basis: "count", stage_count: 1 }];
  const repo: ProgressRepository = {
    upsertSnapshot: async (row) => void rows.push(row),
    latestOnOrBefore: async (_p, date) => rows.filter((r) => r.recorded_on <= date).sort((a, b) => b.recorded_on.localeCompare(a.recorded_on))[0],
    hasAny: async () => rows.length > 0,
  };
  const service = progressService(repo, { stages: async () => [stage({ progressPercent: 42 })], today: () => "2026-12-01" });
  const progress = await service.get("p");
  assert.deepEqual([progress.percent, progress.lastMonth?.percent, progress.changeSinceLastMonth], [42, 30, 12]);
  assert.equal((await service.get("p", "building-1")).changeSinceLastMonth, null);
  await service.record("p");
  assert.equal(rows.at(-1)?.recorded_on, "2026-12-01");
});

test("each building is weighted on its own stages", async () => {
  const repo = { upsertSnapshot: async () => {}, latestOnOrBefore: async () => undefined, hasAny: async () => true } as ProgressRepository;
  const service = progressService(repo, {
    stages: async () => [
      stage({ buildingId: "a", value: 300, progressPercent: 100 }),
      stage({ buildingId: "a", value: 100, progressPercent: 0 }),
      stage({ buildingId: "b", progressPercent: 20 }),
    ],
    today: () => "2026-12-01",
  });
  assert.deepEqual([...(await service.byBuilding("p"))], [["a", 75], ["b", 20]]);
});
