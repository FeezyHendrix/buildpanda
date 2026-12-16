import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCursor } from "./presence.ts";

test("a well-formed pointer passes through", () => {
  assert.deepEqual(parseCursor({ sheetId: "s1", point: [1, 2], draft: [[0, 0], [1, 2]] }), { sheetId: "s1", point: [1, 2], draft: [[0, 0], [1, 2]] });
  assert.deepEqual(parseCursor({ sheetId: "s1", point: null }), { sheetId: "s1", point: null, draft: [] });
});

test("anything off-shape is dropped, never relayed", () => {
  assert.equal(parseCursor({ sheetId: "", point: [1, 2] }), null);
  assert.equal(parseCursor({ sheetId: "s1", point: [1, "2"] }), null);
  assert.equal(parseCursor({ sheetId: "s1", point: [1, Infinity] }), null);
  assert.equal(parseCursor({ sheetId: "s1", point: [1, 2], draft: [["<script>", 0]] }), null);
  assert.equal(parseCursor({ sheetId: "s1", point: [1, 2], draft: Array.from({ length: 65 }, () => [0, 0]) }), null);
  assert.equal(parseCursor({ sheetId: "s1" }), null);
});
