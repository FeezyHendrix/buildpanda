import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityProgressRepository } from "./repository.ts";
import { activityProgressService } from "./service.ts";
import type { ProgressEventRow, ProgressMethod, ProgressReading } from "./types.ts";

function setup(method: ProgressMethod, opts: { hours?: number; quantity?: number; readings?: ProgressReading[] } = {}) {
  const events: Omit<ProgressEventRow, "created_at" | "activity_name">[] = [];
  const applied: { id: string; percent: number; date: string }[] = [];
  const repo = {
    settings: async () => ({ method, updated_at: "2026-12-17", updated_by_name: "Tunde" }),
    activities: async () => [
      { id: "blk", name: "First floor blockwork", phase_name: "Superstructure", status: "InProgress", percent_complete: "40", planned_quantity: "140", quantity_unit: "m2", planned_hours: "200" },
      { id: "roof", name: "Roof covering", phase_name: "Superstructure", status: "Planned", percent_complete: "0", planned_quantity: null, quantity_unit: null, planned_hours: null },
    ],
    entry: async () => ({ id: "ent_1", project_id: "p", log_date: "2026-12-16", body_text: "Blockwork about 60% done. Laid 14 m2 today.", author_id: "u_seg", author_name: "Segun Site" }),
    entryRead: async (id: string) => events.some((e) => e.entry_id === id),
    hoursToDate: async () => new Map([["blk", opts.hours ?? 0]]),
    quantityToDate: async () => new Map([["blk", opts.quantity ?? 0]]),
    insertEvent: async (row: Omit<ProgressEventRow, "created_at" | "activity_name">) => { events.push(row); },
  } as unknown as ActivityProgressRepository;
  const service = activityProgressService(repo, {
    readEntry: async () => opts.readings ?? [],
    applyPercent: async (_p, activity, percent, date) => { applied.push({ id: activity.id, percent, date }); },
  });
  return { service, events, applied };
}

const reading: ProgressReading = { activityId: "blk", percentComplete: 60, quantityDone: 14, evidence: "about 60% done" };

test("Panda AI's stated percentage applies once, with its source on record", async () => {
  const { service, events, applied } = setup("ai_log", { readings: [reading], quantity: 56 });
  assert.deepEqual(await service.fromLog({ projectId: "p", logDate: "2026-12-16", entryId: "ent_1" }), { changed: 1 });
  assert.deepEqual(applied, [{ id: "blk", percent: 60, date: "2026-12-16" }]);
  assert.equal(events[0]!.source, "panda_ai");
  assert.equal(events[0]!.actor_name, "Segun Site");
  assert.equal(events[0]!.evidence, "about 60% done");
  assert.equal(events[0]!.quantity_done, 14);
  assert.deepEqual(await service.fromLog({ projectId: "p", logDate: "2026-12-16", entryId: "ent_1" }), { changed: 0 });
});

test("by quantity, a stated percentage is ignored and the quantity counts against the plan", async () => {
  const { service, applied } = setup("quantity", { readings: [reading], quantity: 56 });
  await service.fromLog({ projectId: "p", logDate: "2026-12-16", entryId: "ent_1" });
  assert.deepEqual(applied, [{ id: "blk", percent: 50, date: "2026-12-16" }]);
  const typed = setup("quantity", { quantity: 105 });
  await typed.service.fromLog({ projectId: "p", logDate: "2026-12-17", activityId: "blk" });
  assert.deepEqual(typed.applied, [{ id: "blk", percent: 75, date: "2026-12-17" }]);
  assert.equal(typed.events[0]!.source, "quantity");
});

test("by hours, logged hours count against planned hours, and an activity with no plan is left alone", async () => {
  const { service, applied } = setup("hours", { hours: 50, readings: [reading] });
  await service.fromLog({ projectId: "p", logDate: "2026-12-17", activityId: "blk", entryId: "ent_1" });
  assert.deepEqual(applied, [{ id: "blk", percent: 25, date: "2026-12-17" }]);
  const none = setup("hours", { hours: 50 });
  await none.service.fromLog({ projectId: "p", logDate: "2026-12-17", activityId: "roof" });
  assert.deepEqual(none.applied, []);
});
