import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFinanceTestApp, needsDatabase, projectInput } from "./design-test-app.ts";

test("funding proof is stored, attributed and unverified; scope, type, size and denied access are enforced", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const proof = await f.file();
    await f.call("POST", "finances/deposits", { amount: 1234.56, description: "Bank transfer", proofFileId: proof.id }, 201);
    const finances = await f.call("GET", "finances");
    assert.deepEqual(finances.ledger[0].proof, { fileId: proof.id, fileName: "proof.png", verified: false });
    const events = await f.call("GET", "finances/events"); assert.equal(events[0].proof.fileId, proof.id);
    const ledger = await f.db("payment_ledger").where({ project_id: f.project.id, proof_file_id: proof.id }).first();
    assert.equal(ledger.created_by_id, f.userId); assert.ok(ledger.created_at);
    for (const [overrides, code] of [[{ project_id: f.other.id }, 403], [{ mime_type: "text/plain" }, 400], [{ size_bytes: 10485761 }, 400]] as const) {
      const rejected = await f.file(overrides); await f.call("POST", "finances/deposits", { amount: 1, proofFileId: rejected.id }, code);
    }
    f.state.grants = { finances: ["view"] }; await f.call("POST", "finances/deposits", { amount: 1 }, 403);
    f.state.grants = {}; await f.call("GET", "finances", undefined, 403); await f.call("GET", `/files/${proof.id}/url`, undefined, 403);
    assert.equal(Number((await f.db("project_finances").where({ project_id: f.project.id }).first()).funds_deposited), 1234.56);
  } finally { await f.close(); }
});

test("expenses preserve stage, receipt and proof; immutable flags and own-expense scope apply to list, detail, totals, exports and files", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const stage = (await f.call("GET", "stages"))[0], proof = await f.file(), receipt = await f.file({ file_name: "receipt.pdf", mime_type: "application/pdf" });
    const expense = await f.call("POST", "transactions", { title: "Cement", category: "materials", amount: 100.25, transactedAt: "2026-02-01", stageId: stage.id, proofFileId: proof.id, receiptFileId: receipt.id, credit: true }, 201);
    assert.equal(expense.proofFileId, proof.id); assert.equal(expense.receiptFileName, "receipt.pdf"); assert.equal(expense.stageId, stage.id);
    await f.call("PUT", `transactions/${expense.id}`, { title: "Cement credit", credit: true });
    await f.call("PUT", `transactions/${expense.id}`, { credit: false }, 400);
    f.state.userId = f.otherId;
    await f.call("POST", "transactions", { title: "Another person", category: "materials", amount: 999, transactedAt: "2026-02-01", stageId: stage.id }, 201);
    f.state.userId = f.userId; f.state.grants.finances = ["view", "viewCosts", "manage"];
    const page = await f.call("GET", "transactions?page=1&pageSize=1"); assert.equal(page.total, 1); assert.equal(page.items[0].id, expense.id);
    const costs = await f.call("GET", "finances/stage-costs"); assert.equal(costs.stages[0].actual, -100.25);
    const analytics = await f.call("GET", "transactions/analytics"); assert.ok(!JSON.stringify(analytics).includes("999"));
    const exported = await f.call("GET", "transactions/export.csv"); assert.ok(!exported.includes("Another person"));
    f.state.userId = f.otherId;
    await f.call("GET", `transactions/${expense.id}`, undefined, 404); await f.call("GET", `/files/${proof.id}/url`, undefined, 403);
    f.state.grants = { stages: ["view", "manage"], finances: ["view"] };
    const publicStages = await f.call("GET", "stages"); assert.ok(!("totalCost" in publicStages[0])); assert.ok(!("expectedCost" in publicStages[0]));
    await f.call("PATCH", `stages/${stage.id}`, { expectedCost: 5 }, 403);
    const summary = await f.call("GET", "finances/summary"); assert.deepEqual(summary.phases, []);
  } finally { await f.close(); }
});

test("project creation persists programme dates, immutable stage baselines and phase membership; CRUD and reorder are scoped", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const stages = await f.call("GET", "stages"), phase = (await f.call("GET", "building-phases"))[0];
    assert.equal(stages[0].buildingPhaseId, phase.id); assert.equal(phase.stageCount, 1);
    assert.equal(stages[0].baselineEndDate.slice(0, 10), "2026-03-01");
    await f.call("PATCH", `stages/${stages[0].id}`, { endDate: "2026-04-01", progressPercent: 50 });
    assert.equal((await f.call("GET", "stages"))[0].baselineEndDate.slice(0, 10), "2026-03-01");
    assert.equal((await f.call("GET", "building-phases"))[0].progressPercent, 50);
    await f.call("DELETE", `building-phases/${phase.id}`, undefined, 409);
    const created = await f.call("POST", "building-phases", { name: "Services" }, 201);
    await f.call("PATCH", `building-phases/${created.id}`, { name: "Finishes" });
    await f.call("POST", "building-phases", { name: " finishes " }, 400);
    const next = await f.call("POST", "stages", { name: "Plaster", buildingPhaseId: created.id }, 201);
    await f.call("PATCH", "stages/reorder", { stageIds: [next.id], buildingPhaseId: created.id });
    await f.call("PATCH", "stages/reorder", { stageIds: [next.id, next.id], buildingPhaseId: created.id }, 400);
    await f.call("POST", `/projects/${f.other.id}/stages`, { name: "Hidden" }, 403);
    const before = Number((await f.db("projects").count("id as n").first())!.n);
    await f.call("POST", "/projects", { ...projectInput, phases: [{ name: "Invalid", stages: [{ name: "Wrong dates", startDate: "2026-04-30", targetDate: "2026-02-01" }] }] }, 400);
    assert.equal(Number((await f.db("projects").count("id as n").first())!.n), before);
    const dashboard = await f.call("GET", "/projects?page=1&pageSize=1"); assert.equal(dashboard.total, 1); assert.equal(dashboard.items[0].id, f.project.id);
    f.state.grants = {}; const denied = await f.call("GET", "/projects?page=1"); assert.equal(denied.total, 0);
    await f.call("GET", "building-phases", undefined, 403);
  } finally { await f.close(); }
});

test("a stage inserted with no phase, as the sample project and proposal conversion do, joins the building's General phase", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const existing = await f.db("project_phases").where({ project_id: f.project.id }).first();
    const insert = (id: string) => f.db("project_phases").insert({ ...existing, id, name: id, building_phase_id: null });
    await insert("stage_no_phase_1"); await insert("stage_no_phase_2");
    const rows = await f.db("project_phases").whereIn("id", ["stage_no_phase_1", "stage_no_phase_2"]).select("building_phase_id");
    assert.ok(rows[0].building_phase_id); assert.equal(rows[0].building_phase_id, rows[1].building_phase_id);
    const phase = await f.db("building_phases").where({ id: rows[0].building_phase_id }).first();
    assert.equal(phase.name, "General"); assert.equal(phase.building_id, existing.building_id);
    const listed = await f.call("GET", "building-phases");
    assert.equal(listed.find((p: { id: string }) => p.id === phase.id).stageCount, 2);
  } finally { await f.close(); }
});
