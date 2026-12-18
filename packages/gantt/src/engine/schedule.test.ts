import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule } from "./schedule.ts";
import { rippleOf } from "./ripple.ts";
import { startReason } from "./explain.ts";
import { workingTime } from "./calendar.ts";
import { formatPredecessors, parsePredecessors } from "./predecessors.ts";
import type { ScheduleTask } from "./types.ts";

// Monday to Friday. 2026-01-05 is a Monday.
const WEEK = { workingDays: [1, 2, 3, 4, 5] };
const run = (tasks: ScheduleTask[], calendar = WEEK) => {
  const result = schedule({ tasks, calendar, projectStart: "2026-01-05" });
  return { ...result, by: new Map(result.tasks.map((t) => [t.id, t])) };
};
const fs = (predecessorId: string, lag = 0) => ({ predecessorId, type: "FS" as const, lag });

test("the calendar skips weekends and holidays both ways", () => {
  const time = workingTime({ workingDays: [1, 2, 3, 4, 5], holidays: ["2026-01-07"] });
  const monday = time.index("2026-01-05");
  assert.equal(time.date(monday + 1), "2026-01-06");
  assert.equal(time.date(monday + 2), "2026-01-08"); // Wednesday is a holiday
  assert.equal(time.index("2026-01-10"), time.index("2026-01-12")); // Saturday counts as Monday
  assert.equal(time.count("2026-01-05", "2026-01-11"), 4);
  assert.equal(time.isWorkingDay("2026-01-07"), false);
});

test("finish-to-start chains run back to back over the weekend, with lag and lead", () => {
  const { by, projectFinish } = run([
    { id: "a", duration: 3 },
    { id: "b", duration: 2, links: [fs("a")] },
    { id: "c", duration: 1, links: [fs("b", 2)] },
    { id: "d", duration: 2, links: [fs("c", -1)] },
  ]);
  assert.deepEqual([by.get("a")!.start, by.get("a")!.finish], ["2026-01-05", "2026-01-07"]);
  assert.deepEqual([by.get("b")!.start, by.get("b")!.finish], ["2026-01-08", "2026-01-09"]);
  assert.equal(by.get("c")!.start, "2026-01-14"); // Monday and Tuesday of wait, then Wednesday
  assert.equal(by.get("d")!.start, "2026-01-14"); // one day of overlap
  assert.equal(projectFinish, "2026-01-15");
});

test("start-to-start, finish-to-finish and start-to-finish links", () => {
  const { by } = run([
    { id: "a", duration: 5 },
    { id: "ss", duration: 2, links: [{ predecessorId: "a", type: "SS", lag: 1 }] },
    { id: "ff", duration: 2, links: [{ predecessorId: "a", type: "FF", lag: 0 }] },
    { id: "sf", duration: 2, links: [{ predecessorId: "ff", type: "SF", lag: 0 }] },
  ]);
  assert.equal(by.get("ss")!.start, "2026-01-06");
  assert.deepEqual([by.get("ff")!.start, by.get("ff")!.finish], ["2026-01-08", "2026-01-09"]);
  // Finishes when ff starts; the project start bounds it, so it waits for Monday.
  assert.equal(by.get("sf")!.start, "2026-01-06");
});

test("float and the critical path: the longer branch is critical, the shorter one has float", () => {
  const { by } = run([
    { id: "dig", duration: 2 },
    { id: "long", duration: 5, links: [fs("dig")] },
    { id: "short", duration: 2, links: [fs("dig")] },
    { id: "roof", duration: 1, links: [fs("long"), fs("short")] },
  ]);
  for (const id of ["dig", "long", "roof"]) assert.equal(by.get(id)!.critical, true, id);
  assert.equal(by.get("short")!.critical, false);
  assert.equal(by.get("short")!.totalFloat, 3);
  assert.equal(by.get("short")!.freeFloat, 3);
  assert.equal(by.get("short")!.lateStart, "2026-01-12");
});

test("constraints: a pinned start holds, a start-no-earlier date pushes, a late limit shows negative float", () => {
  const { by, problems } = run([
    { id: "a", duration: 5 },
    { id: "b", duration: 2, links: [fs("a")], constraint: { type: "SNET", date: "2026-01-20" } },
    { id: "c", duration: 2, constraint: { type: "MSO", date: "2026-01-14" } },
    { id: "d", duration: 3, links: [fs("a")], constraint: { type: "FNLT", date: "2026-01-12" } },
  ]);
  assert.equal(by.get("b")!.start, "2026-01-20");
  assert.equal(by.get("c")!.start, "2026-01-14");
  assert.equal(by.get("d")!.start, "2026-01-12");
  assert.ok(by.get("d")!.totalFloat < 0);
  assert.ok(problems.some((p) => p.taskId === "d" && p.kind === "constraint"));
});

test("milestones sit on the finish of the task before them, and the next task starts the day after", () => {
  const { by } = run([
    { id: "a", duration: 5 },
    { id: "m", duration: 0, links: [fs("a")] },
    { id: "b", duration: 1, links: [fs("m")] },
  ]);
  assert.equal(by.get("m")!.start, "2026-01-09");
  assert.equal(by.get("m")!.milestone, true);
  assert.equal(by.get("b")!.start, "2026-01-12");
});

test("links on a summary reach every task under it, and the summary rolls up", () => {
  const { by } = run([
    { id: "prep", duration: 2 },
    { id: "frame", duration: 0, links: [fs("prep")] },
    { id: "walls", parentId: "frame", duration: 3 },
    { id: "roof", parentId: "frame", duration: 2, links: [fs("walls")] },
    { id: "handover", duration: 1, links: [fs("frame")] },
  ]);
  assert.equal(by.get("walls")!.start, "2026-01-07");
  assert.equal(by.get("frame")!.summary, true);
  assert.deepEqual([by.get("frame")!.start, by.get("frame")!.finish], ["2026-01-07", "2026-01-13"]);
  assert.equal(by.get("handover")!.start, "2026-01-14");
  assert.equal(by.get("frame")!.critical, true);
});

test("a loop is reported and does not stop the rest being scheduled", () => {
  const { by, problems } = run([
    { id: "a", duration: 1, links: [fs("b")] },
    { id: "b", duration: 1, links: [fs("a")] },
    { id: "after", duration: 1, links: [fs("b")] },
  ]);
  assert.deepEqual(problems.filter((p) => p.kind === "loop").map((p) => p.taskId).sort(), ["a", "b"]);
  assert.equal(by.get("after")!.start, "2026-01-06");
});

test("work already started keeps its real start, and finished work is never critical", () => {
  const { by } = run([
    { id: "a", duration: 3, actualStart: "2026-01-07", actualFinish: "2026-01-09", percentComplete: 100 },
    { id: "b", duration: 2, links: [fs("a")] },
  ]);
  assert.equal(by.get("a")!.start, "2026-01-07");
  assert.equal(by.get("a")!.critical, false);
  assert.equal(by.get("b")!.start, "2026-01-12");
});

test("the predecessors column reads and writes Microsoft Project's notation", () => {
  const ids = ["", "t1", "t2", "t3"];
  const parsed = parsePredecessors("1, 2SS+3d, 3ff-1 days, 9, x", (row) => ids[row]);
  assert.deepEqual(parsed.links, [
    { predecessorId: "t1", type: "FS", lag: 0 },
    { predecessorId: "t2", type: "SS", lag: 3 },
    { predecessorId: "t3", type: "FF", lag: -1 },
  ]);
  assert.deepEqual(parsed.invalid, ["9", "x"]);
  assert.equal(formatPredecessors(parsed.links, (id) => ids.indexOf(id)), "1, 2SS+3d, 3FF-1d");
});

test("each task says what placed its start", () => {
  const { by } = run([
    { id: "a", duration: 3 },
    { id: "b", duration: 2, links: [fs("a", 2)] },
    { id: "c", duration: 2, links: [fs("a")], constraint: { type: "SNET", date: "2026-01-19" } },
    { id: "d", duration: 1, links: [fs("a")], constraint: { type: "SNET", date: "2026-01-08" } },
    { id: "e", duration: 2, actualStart: "2026-01-06", links: [fs("a")] },
  ]);
  assert.deepEqual(by.get("a")!.driver, { kind: "start" });
  assert.deepEqual(by.get("b")!.driver, { kind: "link", predecessorId: "a", type: "FS", lag: 2 });
  assert.deepEqual(by.get("c")!.driver, { kind: "constraint", type: "SNET", date: "2026-01-19" });
  // The pin and the link land on the same day: the link is the reason.
  assert.deepEqual(by.get("d")!.driver, { kind: "link", predecessorId: "a", type: "FS", lag: 0 });
  assert.deepEqual(by.get("e")!.driver, { kind: "actual", date: "2026-01-06" });
});

test("a ripple shows what a move would push and how far the finish goes", () => {
  const tasks: ScheduleTask[] = [
    { id: "a", duration: 3 },
    { id: "b", duration: 2, links: [fs("a")] },
    { id: "c", duration: 1 },
  ];
  const input = { tasks, calendar: WEEK, projectStart: "2026-01-05" };
  const ripple = rippleOf(input, { id: "a", start: "2026-01-12" });
  assert.deepEqual(ripple.moved.get("a"), { start: "2026-01-12", finish: "2026-01-14" });
  assert.deepEqual(ripple.moved.get("b"), { start: "2026-01-15", finish: "2026-01-16" });
  assert.equal(ripple.moved.has("c"), false);
  assert.equal(ripple.finishDelta, 5);
  const longer = rippleOf(input, { id: "b", finish: "2026-01-12" });
  assert.deepEqual(longer.moved.get("b"), { start: "2026-01-08", finish: "2026-01-12" });
  assert.equal(longer.finishDelta, 1);
});

test("the reason reads as one plain sentence", () => {
  const names = (id: string) => ({ a: "Blinding" } as Record<string, string>)[id];
  assert.equal(startReason({ kind: "link", predecessorId: "a", type: "FS", lag: 2 }, names), "Starts after Blinding finishes, then 2 working days.");
  assert.equal(startReason({ kind: "link", predecessorId: "a", type: "SS", lag: -1 }, names), "Starts when Blinding starts, overlapping by 1 working day.");
  assert.equal(startReason({ kind: "constraint", type: "SNET", date: "2026-02-27" }, names), "Held by a pinned date: not before 2026-02-27.");
  assert.equal(startReason({ kind: "start" }, names), "Nothing comes before it, so it starts with the programme.");
});
