import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpTitle } from "./follow-up-title.ts";

test("a follow-up title is the first sentence, or a cut at a word", () => {
  assert.equal(
    followUpTitle("Door between kitchen and living room clashes with the column at grid C3. Can we shift it 300mm east?"),
    "Door between kitchen and living room clashes with the column at grid C3.",
  );
  const long = followUpTitle("The waterproofing membrane on the basement retaining wall is not lapped onto the raft as shown on the detail");
  assert.ok(long.endsWith("…") && long.length <= 81 && !/\s…$/.test(long), long);
  assert.equal(followUpTitle("Check lintel"), "Check lintel");
});
