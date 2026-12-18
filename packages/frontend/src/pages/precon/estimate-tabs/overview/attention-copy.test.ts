import assert from "node:assert/strict";
import { test } from "node:test";
import type { AttentionItem, AttentionKey } from "../../../../api/tenders.ts";
import { attentionCopy } from "./attention-copy.ts";

// Listed here because the API module needs a browser to load. The two lines
// under the list fail the type check if a key is added there and not here.
const ATTENTION_KEYS = [
  "bid_decision", "hold_review", "due", "basis_unconfirmed", "basis_changed", "stale_takeoffs", "unreviewed_quantities",
  "start_pricing", "unpriced_lines", "payment_schedule", "client_changes", "expiring", "convert",
] as const satisfies readonly AttentionKey[];
type Unlisted = Exclude<AttentionKey, (typeof ATTENTION_KEYS)[number]>;
const allListed: [Unlisted] extends [never] ? true : false = true;
void allListed;

const item = (key: AttentionItem["key"], extra: Partial<AttentionItem> = {}): AttentionItem => ({ key, severity: "warning", count: null, blocks: null, data: {}, ...extra });

test("every kind of attention item has words and a place to act", () => {
  for (const key of ATTENTION_KEYS) {
    const copy = attentionCopy(item(key));
    assert.ok(copy.title.length > 0 && copy.detail.length > 0 && copy.action.length > 0, key);
    assert.ok(!/undefined|NaN|null/.test(`${copy.title} ${copy.detail}`), `${key}: ${copy.title} ${copy.detail}`);
  }
});

test("a superseded sheet names both revisions", () => {
  const one = attentionCopy(item("stale_takeoffs", { count: 1, data: { sheets: [{ sheetCode: "A-101", label: null, fromRevision: "A", toRevision: "B" }] } }));
  assert.equal(one.title, "A-101 Rev B replaces Rev A");
  assert.equal(one.tab, "takeoff");
  assert.equal(attentionCopy(item("stale_takeoffs", { count: 3, data: { sheets: [] } })).title, "3 measured drawings have a newer revision");
});

test("counts read as singular or plural", () => {
  assert.equal(attentionCopy(item("unpriced_lines", { count: 1 })).title, "1 line has no rate");
  assert.equal(attentionCopy(item("unpriced_lines", { count: 4 })).title, "4 lines have no rate");
  assert.equal(attentionCopy(item("unreviewed_quantities", { count: 12 })).title, "12 quantities await review");
  assert.equal(attentionCopy(item("basis_unconfirmed", { count: 1 })).title, "1 document is not confirmed as the basis");
});

test("a deadline says how close it is, and an overdue one asks for a new date", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  const soon = attentionCopy(item("due", { data: { dueAt: "2026-12-19T10:00:00Z", dueTimezone: "UTC", overdue: false } }), now);
  assert.equal(soon.title, "The price is due in 24 hours");
  const late = attentionCopy(item("due", { severity: "blocker", data: { dueAt: "2026-12-17T10:00:00Z", dueTimezone: "UTC", overdue: true } }), now);
  assert.match(late.title, /^The price was due 17 Dec 2026/);
  assert.equal(late.focus, "basis");
});

test("payment stages and the client's words are quoted exactly", () => {
  assert.equal(attentionCopy(item("payment_schedule", { data: { total: 90 } })).title, "Payment stages total 90%");
  assert.equal(attentionCopy(item("client_changes", { data: { message: "Please split the roof." } })).detail, 'They wrote: "Please split the roof."');
});
