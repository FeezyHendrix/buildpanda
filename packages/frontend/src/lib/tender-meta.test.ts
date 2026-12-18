import assert from "node:assert/strict";
import { test } from "node:test";
import { dueState, estimateStage, fromZonedInput, parseDocumentName, toZonedInput } from "./tender-meta.ts";

test("a file name pre-fills the sheet number, revision, discipline and kind", () => {
  assert.deepEqual(parseDocumentName("A-101 Rev B Ground floor plan.pdf"), {
    title: "Ground floor plan", kind: "drawing", sheetCode: "A-101", revision: "B", discipline: "architectural",
  });
  assert.deepEqual(parseDocumentName("S201_rev2_Foundation layout.dwg"), {
    title: "Foundation layout", kind: "drawing", sheetCode: "S-201", revision: "2", discipline: "structural",
  });
  assert.equal(parseDocumentName("Addendum 1.pdf").kind, "addendum");
  assert.equal(parseDocumentName("Finishes specification.pdf").kind, "specification");
  assert.equal(parseDocumentName("Client BoQ.xlsx").kind, "boq");
  assert.deepEqual(parseDocumentName("site photo.jpg"), { title: "site photo", kind: "drawing", sheetCode: null, revision: null, discipline: null });
});

test("a deadline reads in its own zone and says how far away it is", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  const soon = dueState("2026-12-18T15:00:00Z", "Africa/Lagos", now);
  assert.match(soon.label, /18 Dec 2026, 16:00/);
  assert.deepEqual([soon.relative, soon.tone], ["in 5 hours", "soon"]);
  assert.deepEqual([dueState("2026-12-28T10:00:00Z", "UTC", now).relative, dueState("2026-12-28T10:00:00Z", "UTC", now).tone], ["in 10 days", "calm"]);
  assert.deepEqual([dueState("2026-12-15T10:00:00Z", "UTC", now).relative, dueState("2026-12-15T10:00:00Z", "UTC", now).tone], ["3 days overdue", "overdue"]);
});

test("a wall time in a zone converts to its instant and back", () => {
  assert.equal(fromZonedInput("2026-12-18T16:00", "Africa/Lagos"), "2026-12-18T15:00:00.000Z");
  assert.equal(toZonedInput("2026-12-18T15:00:00.000Z", "Africa/Lagos"), "2026-12-18T16:00");
  // London is on summer time in July: one hour ahead of UTC
  assert.equal(fromZonedInput("2026-07-01T09:30", "Europe/London"), "2026-07-01T08:30:00.000Z");
  assert.equal(fromZonedInput("not a date", "UTC"), null);
});

test("the stage shows the bid decision until the offer is settled", () => {
  assert.equal(estimateStage({ status: "New", bidDecision: null }).label, "To decide");
  assert.equal(estimateStage({ status: "Preparing", bidDecision: "pursue" }).label, "In preparation");
  assert.equal(estimateStage({ status: "Preparing", bidDecision: "hold" }).label, "On hold");
  assert.equal(estimateStage({ status: "Accepted", bidDecision: "pursue" }).label, "Accepted");
  assert.equal(estimateStage({ status: "Lost", bidDecision: null }).label, "Lost");
});
