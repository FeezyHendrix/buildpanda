import assert from "node:assert/strict";
import { test } from "node:test";
import { createsDependencyLoop } from "./cascade.ts";
import type { ActivityRow } from "./types.ts";

const row = (id: string, ...after: string[]) =>
  ({ id, predecessors: JSON.stringify(after.map((activityId) => ({ activityId, type: "FS", lagDays: 0 }))) }) as unknown as ActivityRow;
const after = (...ids: string[]) => ids.map((activityId) => ({ activityId, type: "FS" as const, lagDays: 0 }));

test("an activity cannot follow itself, directly or through a chain", () => {
  const rows = [row("a"), row("b", "a"), row("c", "b"), row("d")];
  assert.equal(createsDependencyLoop(rows, "a", after("a")), true);
  assert.equal(createsDependencyLoop(rows, "a", after("c")), true);
  assert.equal(createsDependencyLoop(rows, "d", after("c")), false);
  assert.equal(createsDependencyLoop(rows, "c", after("a", "b")), false);
});

test("a loop that is already in the programme does not hang the check", () => {
  assert.equal(createsDependencyLoop([row("x", "y"), row("y", "x"), row("z")], "z", after("x")), false);
});
