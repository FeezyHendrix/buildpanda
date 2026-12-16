import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";
import { ForbiddenError } from "../../lib/errors.ts";
import { setJsonTransportForTests } from "../../lib/llm.ts";
import type { QueueManager } from "../../lib/queue/index.ts";
import { connectTestDatabase, seedEditorFixture } from "../panda-ai/pdf-takeoff/editor-db-fixture.ts";
import { defaultDocumentLlm, documentStatus, documentTotal, normalisePlan, planMessages, refreshSections, resolvePlan } from "./document-planner.ts";
import takeoffDocumentRoutes from "./document-routes.ts";
import type { DocumentPlan, Measurement } from "./document-types.ts";

const m = (rowId: string, patch: Partial<Measurement> = {}): Measurement => ({
  rowId, version: 1, description: rowId, group: "Kitchen cabinets", qty: 1, unit: "nr", rate: null, amount: null, drawing: "Plan", createdAt: "2026-11-28T10:00:00.000Z", ...patch,
});

test("the plan decides structure; every figure comes from the measurements", () => {
  const measurements = [m("a", { qty: 7.76, unit: "m", rate: 24500, amount: 190120 }), m("b", { group: "Worktops", qty: 2.21, unit: "m2" }), m("c")];
  const { idByAlias, messages } = planMessages("a quote", measurements);
  // the model sees descriptions and whether a line is priced, never a figure it could copy wrongly
  assert.equal(/7\.76|190120|24500/.test(JSON.stringify(messages)), false);
  const plan: DocumentPlan = {
    title: "Quote", kind: "quote", intro: "", notes: "", columns: ["quantity", "amount", "amount"],
    sections: [{ heading: "Cabinets", rowIds: ["m1", "m1", "made-up", "m3"] }, { heading: "Empty", rowIds: ["nope"] }],
  };
  const resolved = resolvePlan(plan, idByAlias, measurements);
  assert.deepEqual(resolved.columns, ["quantity", "amount"]);
  assert.deepEqual(resolved.sections.map((s) => [s.heading, s.lines.map((l) => l.rowId)]), [["Cabinets", ["a", "c"]]]);
  assert.equal(resolved.sections[0]!.lines[0]!.amount, 190120);
  assert.equal(documentTotal(resolved.columns, resolved.sections[0]!.lines), 190120);
  assert.equal(documentTotal(["quantity"], resolved.sections[0]!.lines), null, "a document that shows no amounts has no total");
});

test("a plan that names nothing real still yields every measurement, by group", () => {
  const measurements = [m("a"), m("b", { group: "Worktops" }), m("c", { group: null })];
  const { idByAlias } = planMessages("anything", measurements);
  const resolved = resolvePlan({ title: "x", kind: "custom", intro: "", notes: "", columns: [], sections: [{ heading: "h", rowIds: ["zzz"] }] }, idByAlias, measurements);
  assert.deepEqual(resolved.sections.map((s) => [s.heading, s.lines.length]), [["Kitchen cabinets", 1], ["Worktops", 1], ["Measurements", 1]]);
  assert.deepEqual(resolved.columns, ["quantity"]);
});

test("sections keyed by heading are read as a list", async () => {
  const restore = setJsonTransportForTests(async () => ({
    content: JSON.stringify({ title: "Quote", kind: "quote", columns: ["quantity"], sections: { Cabinets: { rowIds: ["m1"] }, Worktops: ["m2"] } }),
  }));
  try {
    const plan = await defaultDocumentLlm([{ role: "user", content: "x" }]);
    assert.deepEqual(plan?.sections, [{ heading: "Cabinets", rowIds: ["m1"] }, { heading: "Worktops", rowIds: ["m2"] }]);
    assert.equal(plan?.notes, "");
  } finally {
    restore();
  }
});

test("a loosely worded plan is still a plan", () => {
  const plan = normalisePlan({ title: "", kind: "Quotation", intro: "", notes: "", columns: ["Quantity", "unit", "AMOUNT", 7], sections: [{ heading: "", rowIds: ["m1", "2"] }] });
  assert.deepEqual(plan, { title: "Document", kind: "quote", intro: "", notes: "", columns: ["quantity", "amount"], sections: [{ heading: "Items", rowIds: ["m1", "2"] }] });
  assert.equal(normalisePlan({ title: "x", kind: "cutting list", intro: "", notes: "", columns: [], sections: [{ heading: "h", rowIds: [] }] }).kind, "order");
  assert.equal(normalisePlan({ title: "x", kind: "memo", intro: "", notes: "", columns: [], sections: [{ heading: "h", rowIds: [] }] }).kind, "custom");
});

test("a document knows what changed, what went and what is new since it was made", () => {
  const made = new Date("2026-11-28T12:00:00.000Z");
  const sections = [{ heading: "Cabinets", lines: [m("a"), m("b"), m("gone")] }];
  const now = [m("a"), m("b", { version: 3, qty: 5 }), m("left-out"), m("new", { createdAt: "2026-11-28T13:00:00.000Z" })];
  assert.deepEqual(documentStatus(sections, made, now), { upToDate: false, changed: 1, removed: 1, added: 1 });
  assert.deepEqual(documentStatus([{ heading: "h", lines: [m("a")] }], made, [m("a"), m("left-out")]), { upToDate: true, changed: 0, removed: 0, added: 0 });
  const refreshed = refreshSections(sections, now);
  assert.deepEqual(refreshed[0]!.lines.map((l) => [l.rowId, l.version, l.qty]), [["a", 1, 1], ["b", 3, 5]]);
});

test("documents over HTTP: made from real measurements, edited, kept in step, and guarded", async () => {
  const db = connectTestDatabase();
  const trx = await db.transaction();
  const app = Fastify();
  try {
    const fixture = await seedEditorFixture(trx, "takeoff-documents");
    const takeoffId = `tkf_${fixture.orgId}`;
    await trx("takeoffs").insert({ id: takeoffId, org_id: fixture.orgId, title: "Adeyemi kitchen", audience: "interiors", length_unit: "mm" });
    await trx("precon_sessions").where({ id: fixture.sessionId }).update({ takeoff_id: takeoffId, status: "reviewing" });
    const rows = ["base", "top"].map((name, i) => ({
      id: `${fixture.orgId}_${name}`, bill_id: fixture.billId, sort: i, row_type: "item", description: name === "base" ? "Base units" : "Worktop",
      element_group: name === "base" ? "Kitchen cabinets" : "Worktops", unit: name === "base" ? "m" : "m2", qty: name === "base" ? 7.76 : 2.21,
      rate: name === "base" ? null : 182000, amount: name === "base" ? null : 402220, status: "verified", origin: "manual", version: 1,
    }));
    await trx("precon_boq_rows").insert(rows);

    let asked = "";
    app.decorate("db", trx);
    app.decorate("queue", { enqueue: async () => {} } as unknown as QueueManager);
    app.decorateRequest("requireAuth", () => ({ id: fixture.actor, name: "QA", email: "qa@takeoff.qa.local", emailVerified: true, image: null, role: "user" }));
    app.decorateRequest("requireOrgPermission", function (resource: string, action: string) {
      if (this.headers["x-deny"] === `${resource}:${action}`) throw new ForbiddenError("Not allowed");
      return this.headers["x-other-org"] ? "another-org" : fixture.orgId;
    });
    await app.register(takeoffDocumentRoutes, {
      llmConfigured: () => true,
      llm: async (messages) => {
        asked = String(messages[1]!.content);
        return { title: "Quote for Mrs Adeyemi", kind: "quote", intro: "Thank you for the opportunity.", notes: "", columns: ["quantity", "rate", "amount"], sections: [{ heading: "Kitchen", rowIds: ["m1", "m2", "m9"] }] };
      },
    });
    const base = `/takeoffs/${takeoffId}/documents`;
    const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown, headers: Record<string, string> = {}) =>
      app.inject({ method, url, ...(payload ? { payload } : {}), headers });

    const created = await call("POST", base, { request: "A quote for my client" });
    assert.equal(created.statusCode, 201, created.body);
    const doc = created.json();
    assert.match(asked, /A quote for my client/);
    assert.equal(doc.title, "Quote for Mrs Adeyemi");
    assert.deepEqual(doc.sections[0].lines.map((l: { description: string; qty: number; amount: number | null }) => [l.description, l.qty, l.amount]), [["Base units", 7.76, null], ["Worktop", 2.21, 402220]]);
    assert.equal(doc.total, 402220);
    assert.equal(doc.sections[0].subtotal, 402220);
    assert.deepEqual(doc.status, { upToDate: true, changed: 0, removed: 0, added: 0 });
    assert.deepEqual(doc.leftOut, [], "the plan used every measurement");
    assert.equal((await trx("takeoff_documents").where({ id: doc.id }).first())!.created_by, fixture.actor, "the author is recorded");

    // the human edit
    const edited = await call("PATCH", `${base}/${doc.id}`, { intro: "  Prices valid for 30 days. ", notes: null });
    assert.equal(edited.json().intro, "Prices valid for 30 days.");
    assert.equal((await call("PATCH", `${base}/${doc.id}`, { title: "  " })).statusCode, 400);

    // a measurement changes, one is removed, one is added: the document says so, then catches up
    await trx("precon_boq_rows").where({ id: rows[1]!.id }).update({ qty: 3, amount: 546000, version: 2 });
    await trx("precon_boq_rows").where({ id: rows[0]!.id }).update({ status: "rejected" });
    await trx("precon_boq_rows").insert({ ...rows[0]!, id: `${fixture.orgId}_new`, description: "Upstand", sort: 5, created_at: new Date(Date.now() + 60_000) });
    const listed = (await call("GET", base)).json() as { id: string; status: unknown; total: number }[];
    assert.deepEqual(listed[0]!.status, { upToDate: false, changed: 1, removed: 1, added: 1 });
    assert.equal(listed[0]!.total, 402220, "the document still shows the figures it was made with");
    const refreshed = (await call("POST", `${base}/${doc.id}/refresh`)).json();
    assert.deepEqual(refreshed.sections[0].lines.map((l: { description: string; qty: number }) => [l.description, l.qty]), [["Worktop", 3]]);
    assert.equal(refreshed.total, 546000);
    assert.equal(refreshed.status.changed + refreshed.status.removed, 0);

    // guards: another organization, and each permission
    assert.equal((await call("GET", base, undefined, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await call("GET", `${base}/${doc.id}`, undefined, { "x-other-org": "yes" })).statusCode, 404);
    assert.equal((await call("GET", base, undefined, { "x-deny": "takeoffs:view" })).statusCode, 403);
    for (const [method, url, payload] of [["POST", base, { request: "another" }], ["PATCH", `${base}/${doc.id}`, { title: "x" }], ["POST", `${base}/${doc.id}/refresh`, undefined], ["DELETE", `${base}/${doc.id}`, undefined]] as const) {
      assert.equal((await call(method, url, payload, { "x-deny": "takeoffs:edit" })).statusCode, 403, `${method} ${url}`);
    }
    assert.equal((await call("DELETE", `${base}/${doc.id}`)).statusCode, 204);
    assert.equal((await call("GET", `${base}/${doc.id}`)).statusCode, 404);
  } finally {
    await app.close();
    await trx.rollback();
    await db.destroy();
  }
});
