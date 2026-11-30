import assert from "node:assert/strict";
import { test } from "node:test";
import { runningTotal } from "../components/molecules/precon-sheet-viewer/measure-maths.ts";
import { displayMeasure, profileFor } from "./measure-profile.ts";

test("lengths show in millimetres only when the take-off asks; other units never change", () => {
  assert.equal(displayMeasure(7.76, "m", "mm"), "7,760 mm");
  assert.equal(displayMeasure(7.76, "m", "m"), "7.76 m");
  assert.equal(displayMeasure(0.6, "m", "mm"), "600 mm");
  assert.equal(displayMeasure(2.21, "m2", "mm"), "2.21 m²");
  assert.equal(displayMeasure(1.5, "m3", "mm"), "1.5 m³");
  assert.equal(displayMeasure(4, "nr", "mm"), "4 nr");
  assert.equal(displayMeasure(null, "m", "mm"), "—");
});

test("a take-off with no audience keeps the surveyor's words and metres", () => {
  assert.deepEqual(profileFor(undefined, undefined), { plain: false, lengthUnit: "m" });
  assert.deepEqual(profileFor("interiors", "mm"), { plain: true, lengthUnit: "mm" });
  assert.deepEqual(profileFor("surveyor", "m"), { plain: false, lengthUnit: "m" });
});

test("the running total while drawing follows the take-off's unit", () => {
  // 50 mm per point: 20 points are one metre
  const line = [[0, 0], [20, 0]];
  assert.equal(runningTotal("polyline", line, 50), "1 m so far");
  assert.equal(runningTotal("polyline", line, 50, "mm"), "1,000 mm so far");
  const square = [[0, 0], [20, 0], [20, 20], [0, 20]];
  assert.equal(runningTotal("area", square, 50, "mm"), "1 m² so far · perimeter 4,000 mm");
  assert.equal(runningTotal("area", square, 50), "1 m² so far · perimeter 4 m");
});
