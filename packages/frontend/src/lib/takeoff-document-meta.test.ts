import assert from "node:assert/strict";
import { test } from "node:test";
import type { TakeoffDocument } from "../api/takeoff-documents.ts";
import { documentCsv, statusLabel } from "./takeoff-document-meta.ts";

test("the status says what moved, and nothing when nothing did", () => {
  assert.equal(statusLabel({ upToDate: true, changed: 0, removed: 0, added: 0 }), "Up to date");
  assert.equal(statusLabel({ upToDate: false, changed: 2, removed: 0, added: 0 }), "2 changed since");
  assert.equal(statusLabel({ upToDate: false, changed: 1, removed: 1, added: 3 }), "1 changed, 1 removed, 3 new since");
});

test("the CSV carries each line once, with commas and quotes kept inside their cell", () => {
  const document = {
    sections: [{ heading: "Kitchen", subtotal: null, lines: [{ rowId: "a", version: 1, description: 'Base unit, 600 "wide"', qty: 7.76, unit: "m", rate: null, amount: null, drawing: "Plan" }] }],
  } as unknown as TakeoffDocument;
  assert.equal(documentCsv(document), 'Section,Description,Quantity,Unit,Rate,Amount,Drawing\nKitchen,"Base unit, 600 ""wide""",7.76,m,,,Plan');
});
