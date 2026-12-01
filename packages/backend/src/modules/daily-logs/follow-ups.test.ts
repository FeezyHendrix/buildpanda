import { test } from "node:test";
import assert from "node:assert/strict";
import { followUpsService } from "./follow-ups.ts";
import type { DailyLogEntryRow } from "./types.ts";

const entry = {
  id: "e1", project_id: "p1", log_date: "2026-11-28", author_id: "u1",
  body_text: "Received 200 bags of cement from Dangote. Engineer inspected the slab rebar.", body_html: null,
} as DailyLogEntryRow;

function service(items: Array<{ kind: string; title: string; evidence: string; fields?: Record<string, unknown> }>, seen: { prompt?: string } = {}) {
  return followUpsService({
    entryById: async (id) => (id === "e1" ? entry : undefined),
    ask: async (messages) => {
      seen.prompt = String(messages[1]!.content);
      return { data: { items: items.map((i) => ({ fields: {}, ...i })) } };
    },
  });
}

test("suggests only kinds the caller may record, and shows the model what exists", async () => {
  const seen: { prompt?: string } = {};
  const svc = service(
    [
      { kind: "delivery", title: "200 bags of cement from Dangote", evidence: "Received 200 bags", fields: { material: "cement", quantity: 200, unit: "bags", price: 9, supplier: { x: 1 } } },
      { kind: "delivery", title: "Doors", evidence: "doors", fields: { material: "doors", quantity: 1, unit: "set" } },
      { kind: "inspection", title: "Slab rebar inspection", evidence: "Engineer inspected" },
      { kind: "made-up", title: "x", evidence: "" },
    ],
    seen,
  );
  const out = await svc.suggest("p1", "2026-11-28", "e1", "u1", { delivery: async () => ["50 bags Sand"] });
  assert.deepEqual(out.map((s) => s.kind), ["delivery", "delivery"]);
  // a quantity the entry never wrote is dropped, and its unit with it
  assert.deepEqual(out[1]!.fields, { material: "doors" });
  // unknown field names and non-text values never reach the form
  assert.deepEqual(out[0]!.fields, { material: "cement", quantity: 200, unit: "bags" });
  assert.match(seen.prompt!, /50 bags Sand/);
  assert.doesNotMatch(seen.prompt!, /inspection:/);
});

test("stays silent with no permitted kind, and when a lookup fails", async () => {
  const svc = service([{ kind: "delivery", title: "cement", evidence: "" }]);
  assert.deepEqual(await svc.suggest("p1", "2026-11-28", "e1", "u1", {}), []);
  const failing = { delivery: async (): Promise<string[]> => { throw new Error("down"); } };
  assert.deepEqual(await svc.suggest("p1", "2026-11-28", "e1", "u1", failing), []);
});

test("another person's entry, or another project's, is not found", async () => {
  const svc = service([]);
  const sources = { delivery: async () => [] };
  await assert.rejects(svc.suggest("p1", "2026-11-28", "e1", "u2", sources), /not found/i);
  await assert.rejects(svc.suggest("p2", "2026-11-28", "e1", "u1", sources), /not found/i);
});
