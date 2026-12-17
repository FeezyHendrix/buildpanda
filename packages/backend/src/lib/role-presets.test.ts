import assert from "node:assert/strict";
import { test } from "node:test";
import { presetRoleKey, ROLE_PRESET_SIDES } from "./role-presets.ts";

test("a preset label from the invite form becomes its role key", () => {
  assert.equal(presetRoleKey("Client"), "client");
  assert.equal(presetRoleKey(" Site Agent "), "site_agent");
  assert.equal(presetRoleKey("Resident Engineer"), "resident_engineer");
  assert.equal(ROLE_PRESET_SIDES[presetRoleKey("Quantity Surveyor")], "contractor");
});

test("a custom role keeps the words the user typed", () => {
  assert.equal(presetRoleKey("Lead Engineer"), "Lead Engineer");
  assert.equal(presetRoleKey("site_agent"), "site_agent");
});
