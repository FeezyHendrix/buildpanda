import { test } from "node:test";
import assert from "node:assert/strict";
import { activityRow, fakeRepository, type FakeStore } from "./fake-repository.ts";
import { programmeScheduler } from "./scheduler.ts";
import { constraintForCreate, constraintForUpdate, touchesSchedule } from "./constraint-input.ts";
import type { ActivityRow } from "./types.ts";

// Monday to Friday; 2026-01-05 is a Monday.
const CALENDAR = { workingDays: [1, 2, 3, 4, 5], holidays: [] };
const day = (date: string) => `${date}T00:00:00.000Z`;
const fs = (activityId: string) => [{ activityId, type: "FS" as const, lagDays: 0 }];

function setup(rows: Partial<ActivityRow>[]) {
  const store: FakeStore = { activities: rows.map((r) => activityRow(r)), delays: [], reasons: [], events: [] };
  const shifted: string[] = [];
  const scheduler = programmeScheduler({
    repository: fakeRepository(store),
    calendarFor: async () => CALENDAR,
    onActivitiesShifted: async (_p, moves) => { shifted.push(...moves.map((m) => m.id)); },
  });
  const row = (id: string) => store.activities.find((a) => a.id === id)!;
  return { store, scheduler, row, shifted };
}

const dig = { id: "dig", name: "Dig", planned_start_at: day("2026-01-05"), planned_end_at: day("2026-01-07"), constraint_type: "SNET" as const, constraint_date: day("2026-01-05") };

test("a longer predecessor pushes what follows, with an event and a baseline, and key dates are told", async () => {
  const { scheduler, row, store, shifted } = setup([
    { ...dig, planned_end_at: day("2026-01-09") },
    { id: "pour", name: "Pour", planned_start_at: day("2026-01-08"), planned_end_at: day("2026-01-08"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
  ]);
  const moves = await scheduler.reschedule("prj_1", { actorId: "u1", summary: "Dig took longer" });
  assert.deepEqual(moves.map((m) => [m.id, m.days]), [["pour", 2]]);
  assert.equal(row("pour").planned_start_at, day("2026-01-12"));
  assert.equal(new Date(row("pour").baseline_start_at!).toISOString(), day("2026-01-08"));
  assert.equal(store.events[0]!.kind, "auto_schedule");
  assert.deepEqual(shifted, ["pour"]);
});

test("as soon as possible pulls a task back; a typed start holds it", async () => {
  const { scheduler, row } = setup([
    dig,
    { id: "asap", name: "Asap", planned_start_at: day("2026-01-14"), planned_end_at: day("2026-01-14"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
    { id: "typed", name: "Typed", planned_start_at: day("2026-01-14"), planned_end_at: day("2026-01-14"), predecessors: fs("dig"), constraint_type: "SNET", constraint_date: day("2026-01-14") },
  ]);
  await scheduler.reschedule("prj_1", { actorId: null, summary: "x" });
  assert.equal(row("asap").planned_start_at, day("2026-01-08"));
  assert.equal(row("typed").planned_start_at, day("2026-01-14"));
});

test("the schedule shows float, the critical path and what is out of step, without saving", async () => {
  const { scheduler, row } = setup([
    dig,
    { id: "long", name: "Long", planned_start_at: day("2026-01-08"), planned_end_at: day("2026-01-14"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
    { id: "short", name: "Short", planned_start_at: day("2026-01-09"), planned_end_at: day("2026-01-09"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
  ]);
  const programme = (await scheduler.compute("prj_1"))!;
  const by = new Map(programme.result.tasks.map((t) => [t.id, t]));
  assert.equal(by.get("long")!.critical, true);
  assert.equal(by.get("short")!.totalFloat, 4);
  assert.deepEqual(programme.outOfStep.map((r) => r.id), ["short"]);
  assert.equal(row("short").planned_start_at, day("2026-01-09"));
});

test("started work begins on its actual start and keeps its length; cancelled work is left out", async () => {
  const { scheduler, row } = setup([
    { ...dig, planned_end_at: day("2026-01-09") },
    { id: "started", name: "Started", planned_start_at: day("2026-01-06"), planned_end_at: day("2026-01-07"), actual_start_at: day("2026-01-08"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
    { id: "gone", name: "Gone", status: "Cancelled", planned_start_at: day("2026-01-20"), planned_end_at: day("2026-01-20"), predecessors: fs("dig"), constraint_type: "ASAP", constraint_date: null },
  ]);
  await scheduler.reschedule("prj_1", { actorId: null, summary: "x" });
  assert.equal(row("started").planned_start_at, day("2026-01-08"));
  assert.equal(row("started").planned_end_at, day("2026-01-09"));
  assert.equal(new Date(row("started").baseline_start_at!).toISOString(), day("2026-01-06"));
  assert.equal(row("gone").planned_start_at, day("2026-01-20"));
});

test("constraints from the form: links mean as soon as possible, a typed or dragged start pins it", () => {
  const base = { name: "n", activityType: "t", plannedStartAt: day("2026-01-05"), plannedEndAt: day("2026-01-06") };
  assert.equal(constraintForCreate(base).constraint_type, "SNET");
  assert.equal(constraintForCreate({ ...base, predecessors: fs("dig") }).constraint_type, "ASAP");
  const existing = activityRow({ ...dig, constraint_type: "ASAP", constraint_date: null });
  assert.deepEqual(constraintForUpdate(existing, { plannedStartAt: day("2026-01-12") }), { constraint_type: "SNET", constraint_date: day("2026-01-12") });
  assert.deepEqual(constraintForUpdate(existing, { constraintType: "ASAP" }), { constraint_type: "ASAP", constraint_date: null });
  assert.throws(() => constraintForUpdate(existing, { constraintType: "MSO", constraintDate: null }), /needs a date/);
});

test("pinning keeps a delayed activity at its new start", async () => {
  const { scheduler, row } = setup([{ ...dig, constraint_type: "ASAP", constraint_date: null, planned_start_at: day("2026-01-12"), planned_end_at: day("2026-01-14") }]);
  await scheduler.pinStart("dig");
  assert.equal(row("dig").constraint_type, "SNET");
  assert.equal(row("dig").constraint_date, day("2026-01-12"));
});

test("work that started later than planned finishes later by the same length, and a second pass moves nothing", async () => {
  const { scheduler, row } = setup([
    dig,
    { id: "late", name: "Late", status: "InProgress", planned_start_at: day("2026-01-08"), planned_end_at: day("2026-01-09"), actual_start_at: day("2026-01-14"), predecessors: fs("dig"), constraint_type: "SNET", constraint_date: day("2026-01-08") },
  ]);
  await scheduler.reschedule("prj_1", { actorId: null, summary: "x" });
  assert.equal(row("late").planned_start_at, day("2026-01-14"));
  assert.equal(row("late").planned_end_at, day("2026-01-15"));
  assert.deepEqual(await scheduler.reschedule("prj_1", { actorId: null, summary: "x" }), []);
  assert.deepEqual((await scheduler.compute("prj_1"))!.outOfStep, []);
});

test("saving a form with the same dates and links does not reschedule; a real change does", () => {
  const existing = activityRow({ ...dig, predecessors: fs("x") });
  const same = { name: "Renamed", notes: "n", plannedStartAt: "2026-01-05T08:00:00.000Z", plannedEndAt: day("2026-01-07"), predecessors: fs("x"), status: "Planned" as const };
  assert.equal(touchesSchedule(existing, same), false);
  assert.equal(touchesSchedule(existing, { ...same, plannedEndAt: day("2026-01-08") }), true);
  assert.equal(touchesSchedule(existing, { ...same, predecessors: [] }), true);
});
