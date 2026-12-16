import { test } from "node:test";
import assert from "node:assert/strict";
import { riskFromRegister, statusFromVariance } from "./standing.ts";

test("status follows the gap to plan", () => {
  assert.equal(statusFromVariance(null), "On Track");
  assert.equal(statusFromVariance(4), "On Track");
  assert.equal(statusFromVariance(-2), "On Track");
  assert.equal(statusFromVariance(-3), "At Risk");
  assert.equal(statusFromVariance(-9), "At Risk");
  assert.equal(statusFromVariance(-10), "Delayed");
});

test("risk is the worst open risk; closed, mitigated and occurred ones do not count", () => {
  assert.equal(riskFromRegister([]), "Low");
  assert.equal(riskFromRegister([{ severity: "High", status: "mitigated" }, { severity: "Medium", status: "open" }]), "Medium");
  assert.equal(riskFromRegister([{ severity: "High", status: "open" }, { severity: "Low", status: "open" }]), "High");
  assert.equal(riskFromRegister([{ severity: "High", status: "closed" }, { severity: "High", status: "occurred" }]), "Low");
});
