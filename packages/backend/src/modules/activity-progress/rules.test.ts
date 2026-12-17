import assert from "node:assert/strict";
import { test } from "node:test";
import { percentFromReading, percentOfPlan, quotedFromEntry } from "./rules.ts";

test("progress against plan is capped and needs a plan", () => {
  assert.equal(percentOfPlan(20, 140), 14.3);
  assert.equal(percentOfPlan(200, 140), 100);
  assert.equal(percentOfPlan(20, null), null);
  assert.equal(percentOfPlan(20, 0), null);
});

test("a reading counts only when its quote is in the entry", () => {
  const entry = "Bricklayers finished the first floor blockwork, about 60% done overall. Laid 20 m2 today.";
  assert.equal(quotedFromEntry("about 60% done", entry), true);
  assert.equal(quotedFromEntry("Laid 20 m²  today", entry), false);
  assert.equal(quotedFromEntry("laid 20 m2 today", entry), true);
  assert.equal(quotedFromEntry("roof is 90% complete", entry), false);
});

test("a stated percentage wins under ai_log; quantities add up against the plan", () => {
  const r = { activityId: "a", percentComplete: 60, quantityDone: 20, evidence: "x" };
  assert.equal(percentFromReading(r, 140, 50, true), 60);
  assert.equal(percentFromReading(r, 140, 50, false), 50);
  assert.equal(percentFromReading({ ...r, percentComplete: null }, null, 0, true), null);
});
