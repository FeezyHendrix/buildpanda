import assert from "node:assert/strict";
import { test } from "node:test";
import { lineToRow } from "./boq-readers.ts";

test("a printed BoQ line becomes description, quantity, unit, rate and amount", () => {
  assert.deepEqual(
    lineToRow(["A2", "Excavate trench for strip foundation not exceeding 1.5m deep", "45.50", "m3", "₦2,500.00", "113,750.00"]),
    {
      code: "A2",
      description: "Excavate trench for strip foundation not exceeding 1.5m deep",
      quantity: 45.5,
      unit: "m3",
      rate: 2500,
      amount: 113750,
      line: "A2 | Excavate trench for strip foundation not exceeding 1.5m deep | 45.50 | m3 | ₦2,500.00 | 113,750.00",
    },
  );
  const lump = lineToRow(["Allow for mobilisation", "Sum", "1,500,000"]);
  assert.equal(lump?.quantity, 1);
  assert.equal(lump?.amount, 1_500_000);
  assert.equal(lump?.unit, "Sum");
  assert.equal(lineToRow(["12", "34"]), null);
});
