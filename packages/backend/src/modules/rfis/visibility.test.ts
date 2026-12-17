import assert from "node:assert/strict";
import { test } from "node:test";
import { outsiderMaySee } from "./access.ts";

const rfi = (visibility: string, ballInCourt: string | null, createdBy: string | null) =>
  ({ visibility, ball_in_court_id: ballInCourt, created_by_id: createdBy });

test("an outsider sees shared RFIs and the internal ones assigned to or raised by them", () => {
  assert.equal(outsiderMaySee(rfi("shared", null, null), "kemi"), true);
  assert.equal(outsiderMaySee(rfi("internal", "kemi", "tunde"), "kemi"), true);
  assert.equal(outsiderMaySee(rfi("internal", null, "kemi"), "kemi"), true);
  assert.equal(outsiderMaySee(rfi("internal", "tunde", "tunde"), "kemi"), false);
});
