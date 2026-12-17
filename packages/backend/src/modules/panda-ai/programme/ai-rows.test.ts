import assert from "node:assert/strict";
import { test } from "node:test";
import { indentLevels, outlineNumbers, parsePredecessors, rowsToProgramme } from "./ai-rows.ts";

test("the predecessor column is read exactly and unknown rows are dropped", () => {
  const known = new Set(["3", "5", "12"]);
  const { links, dropped } = parsePredecessors("3FS+2 days, 5SS; 12FF-1w, 99", known);
  assert.deepEqual(links, [
    { refId: "3", type: "FS", lagDays: 2 },
    { refId: "5", type: "SS", lagDays: 0 },
    { refId: "12", type: "FF", lagDays: -5 },
  ]);
  assert.equal(dropped, 1);
});

test("indent levels become outline numbers when the file prints no WBS", () => {
  assert.deepEqual(outlineNumbers([1, 2, 2, 3, 1, 2]), ["1", "1.1", "1.2", "1.2.1", "2", "2.1"]);
});

test("the project summary row names the project and the rows below become phases", () => {
  const { parsed, warnings } = rowsToProgramme(
    [
      { id: "0", name: "Ikoyi Terrace", level: 1, start: "2026-01-05", finish: "2026-12-18" },
      { id: "1", name: "Substructure", level: 2, start: "2026-01-05", finish: "2026-03-27" },
      { id: "2", name: "Excavation", level: 3, start: "2026-01-05", finish: "2026-01-23", durationDays: 15 },
      { id: "3", name: "Foundations", level: 3, start: "2026-01-26", finish: "2026-01-20", predecessors: "2FS" },
      { id: "4", name: "Superstructure", level: 2, start: "2026-03-30", finish: null },
      { id: "5", name: "Frame complete", level: 3, durationDays: 0, predecessors: "3, 40" },
    ],
    null,
  );
  assert.equal(parsed.projectName, "Ikoyi Terrace");
  assert.equal(parsed.skippedTaskCount, 1);
  assert.deepEqual(parsed.tasks.map((t) => [t.wbs, t.outlineLevel, t.isSummary]), [
    ["1", 1, true], ["1.1", 2, false], ["1.2", 2, false], ["2", 1, true], ["2.1", 2, false],
  ]);
  assert.equal(parsed.tasks[2]!.start, "2026-01-20T00:00:00.000Z");
  assert.deepEqual(parsed.tasks[2]!.predecessors, [{ refId: "2", type: "FS", lagDays: 0 }]);
  assert.equal(parsed.tasks[4]!.isMilestone, true);
  assert.equal(warnings.length, 3);
});

test("outline levels come from where each name starts on the page", () => {
  const cells = [
    { x: 30, text: "ID" }, { x: 60, text: "Task Name" },
    { x: 30, text: "0" }, { x: 60, text: "Ikoyi Terrace" },
    { x: 30, text: "1" }, { x: 72, text: "Preliminaries" },
    { x: 30, text: "2" }, { x: 84, text: "Site mobilisation and" },
    { x: 30, text: "3" }, { x: 84, text: "Setting out" },
    { x: 30, text: "4" }, { x: 72.4, text: "Substructure" },
  ];
  assert.deepEqual(
    indentLevels(["Ikoyi Terrace", "Preliminaries", "Site mobilisation and hoarding", "Setting out", "Substructure"], cells),
    [1, 2, 3, 3, 2],
  );
  assert.equal(indentLevels(["Ikoyi Terrace", "Missing one", "Missing two"], cells), null);
});
