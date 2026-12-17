import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateGroupStages } from "./convert-mappers.ts";
import type { EstimateItem } from "./types.ts";

const line = (groupLabel: string, total: number) => ({ groupLabel, total }) as EstimateItem;

test("each estimate group becomes a stage priced from its lines, before VAT", () => {
  const stages = estimateGroupStages([line("Substructure", 2_220_000), line("Substructure", 20_825_000), line("Superstructure", 9_472_000)], 0);
  assert.deepEqual(stages, [{ name: "Substructure", value: 23_045_000 }, { name: "Superstructure", value: 9_472_000 }]);
});

test("contingency is spread over the stages and the stages add up to the price", () => {
  const stages = estimateGroupStages([line("A", 100), line("B", 200), line("C", 33.33)], 10);
  const total = stages.reduce((sum, stage) => sum + stage.value, 0);
  assert.equal(Math.round(total * 100) / 100, Math.round(333.33 * 1.1 * 100) / 100);
});

test("an unnamed group is called Works, and an unpriced estimate gives no stages", () => {
  assert.equal(estimateGroupStages([line(" ", 50)], 0)[0]!.name, "Works");
  assert.deepEqual(estimateGroupStages([line("A", 0)], 0), []);
});
