import assert from "node:assert/strict";
import { test } from "node:test";
import { billedVatPct } from "./company-vat.ts";

test("only a company that charges VAT adds it to what it bills", () => {
  assert.equal(billedVatPct({ charges_vat: true, default_tax_pct: "7.50" }), 7.5);
  assert.equal(billedVatPct({ charges_vat: true, default_tax_pct: null }), 7.5);
  assert.equal(billedVatPct({ charges_vat: false, default_tax_pct: "7.50" }), 0);
  assert.equal(billedVatPct(undefined), 0);
});
