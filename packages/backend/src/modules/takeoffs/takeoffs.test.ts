import { test } from "node:test";
import assert from "node:assert/strict";
import { takeoffsService } from "./service.ts";
import type { TakeoffRow } from "./types.ts";

// In-memory stand-ins for the three stores the service composes.
function harness(seed: Partial<TakeoffRow>[] = []) {
  const now = new Date("2026-11-28T10:00:00Z");
  const rows: TakeoffRow[] = seed.map((r, i) => ({
    id: `tkf_${i}`, org_id: "org_a", title: "Kitchen", audience: "surveyor", length_unit: "m", proposal_id: null, created_by: "u1", created_at: now, updated_at: now, ...r,
  }));
  const plans: { id: string; proposalId: string | null; takeoffId: string | null; sheetCode: string | null; revisionStatus: string; supersedes: string | null }[] = [];
  const moved: string[] = [];
  const applied = { count: 0 };
  const service = takeoffsService({
    repo: {
      byId: async (id: string, orgId: string) => rows.find((r) => r.id === id && r.org_id === orgId),
      byProposal: async (proposalId: string) => rows.find((r) => r.proposal_id === proposalId),
      listByOrg: async () => [],
      insert: async (row: Omit<TakeoffRow, "created_at" | "updated_at">) => { const full = { ...row, created_at: now, updated_at: now }; rows.push(full); return full; },
      insertForProposal: async (row: Omit<TakeoffRow, "created_at" | "updated_at">) => { if (!rows.some((r) => r.proposal_id === row.proposal_id)) rows.push({ ...row, created_at: now, updated_at: now }); },
      update: async (id: string, patch: Partial<TakeoffRow>) => Object.assign(rows.find((r) => r.id === id)!, patch),
      touch: async () => 1,
      remove: async (id: string) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
      appliedLineCount: async () => applied.count,
    } as never,
    plans: {
      listTakeoffPlans: async (takeoffId: string, proposalId: string | null) => plans.filter((p) => p.takeoffId === takeoffId || (proposalId !== null && p.proposalId === proposalId)),
      findCurrentTakeoffPlanBySheetCode: async (takeoffId: string, _p: string | null, code: string) => plans.find((p) => p.takeoffId === takeoffId && p.sheetCode === code && p.revisionStatus === "current") ?? null,
      insertPlan: async (d: { id: string; proposalId: string | null; takeoffId?: string | null; sheetCode: string | null }) => { plans.push({ id: d.id, proposalId: d.proposalId, takeoffId: d.takeoffId ?? null, sheetCode: d.sheetCode, revisionStatus: "current", supersedes: null }); },
      supersedePlan: async (oldId: string, byId: string) => { plans.find((p) => p.id === oldId)!.revisionStatus = "superseded"; plans.find((p) => p.id === byId)!.supersedes = oldId; },
      detachPlansFromProposal: async (takeoffId: string) => { for (const p of plans) if (p.takeoffId === takeoffId) p.proposalId = null; },
      movePlansToProposal: async (takeoffId: string, proposalId: string) => { for (const p of plans) if (p.takeoffId === takeoffId) p.proposalId = proposalId; moved.push("plans"); },
    } as never,
    sessions: { listSessionsForTakeoff: async () => [], linkTakeoffToProposal: async () => { moved.push("sessions"); }, unlinkTakeoffFromProposal: async () => { moved.push("sessions-back"); }, deleteTakeoffSessions: async () => { moved.push("sessions-deleted"); } },
  });
  return { service, rows, plans, moved, applied };
}

test("a take-off needs no proposal, and interior work defaults to millimetres", async () => {
  const { service } = harness();
  const kitchen = await service.create("org_a", "u1", { title: "  Adeyemi kitchen ", audience: "interiors" });
  assert.equal(kitchen.title, "Adeyemi kitchen");
  assert.equal(kitchen.proposalId, null);
  assert.equal(kitchen.lengthUnit, "mm");
  assert.equal((await service.create("org_a", "u1", { title: "Block A" })).lengthUnit, "m");
});

test("another organization cannot open, change or add to a take-off", async () => {
  const { service } = harness([{}]);
  await assert.rejects(service.folder("tkf_0", "org_b"), /not found/i);
  await assert.rejects(service.update("tkf_0", "org_b", { title: "x" }), /not found/i);
  await assert.rejects(service.addDrawing("tkf_0", "org_b", "u9", { fileId: "f" }), /not found/i);
  await assert.rejects(service.linkProposal("tkf_0", "org_b", "prop_1"), /not found/i);
});

test("a new revision supersedes the current sheet and keeps the old one", async () => {
  const { service, plans } = harness([{}]);
  await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f1", sheetCode: "A-101", revision: "A" });
  const after = await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f2", sheetCode: " A-101 ", revision: "B" });
  assert.equal(after.length, 2);
  const [revA, revB] = plans;
  assert.equal(revA!.revisionStatus, "superseded");
  assert.equal(revB!.revisionStatus, "current");
  assert.equal(revB!.supersedes, revA!.id);
  // a drawing with no sheet code never supersedes anything
  await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f3" });
  assert.equal(plans.filter((p) => p.revisionStatus === "current").length, 2);
});

test("only a drawing in the folder can be measured from it", async () => {
  const { service, plans } = harness([{}, {}]);
  await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f1" });
  assert.equal((await service.requireDrawing("tkf_0", "org_a", plans[0]!.id)).plan.id, plans[0]!.id);
  await assert.rejects(service.requireDrawing("tkf_1", "org_a", plans[0]!.id), /not found/i);
});

test("work started on a proposal gets exactly one folder", async () => {
  const { service, rows } = harness();
  const first = await service.ensureForProposal("org_a", "prop_1", "Lekki duplex", "u1");
  const again = await service.ensureForProposal("org_a", "prop_1", "Lekki duplex", "u2");
  assert.equal(first, again);
  assert.equal(rows.length, 1);
});

test("linking to a proposal moves drawings and sessions, once", async () => {
  const { service, plans, moved } = harness([{}, { proposal_id: "prop_taken" }]);
  await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f1" });
  await assert.rejects(service.linkProposal("tkf_0", "org_a", "prop_taken"), /already has a take-off/);
  const linked = await service.linkProposal("tkf_0", "org_a", "prop_1");
  assert.equal(linked.proposalId, "prop_1");
  assert.equal(plans[0]!.proposalId, "prop_1");
  assert.deepEqual(moved.sort(), ["plans", "sessions"]);
  // the same link again is a no-op; a different proposal is refused
  await service.linkProposal("tkf_0", "org_a", "prop_1");
  assert.equal(moved.length, 2);
  await assert.rejects(service.linkProposal("tkf_0", "org_a", "prop_2"), /already linked/);
});

test("unlinking takes the take-off's drawings back, unless the estimate stands on it", async () => {
  const { service, plans, moved, applied } = harness([{}]);
  await service.addDrawing("tkf_0", "org_a", "u1", { fileId: "f1" });
  await service.linkProposal("tkf_0", "org_a", "prop_1");
  assert.equal(plans[0]!.proposalId, "prop_1");
  applied.count = 2;
  await assert.rejects(service.unlinkProposal("tkf_0", "org_a"), /estimate uses measurements/);
  applied.count = 0;
  await assert.rejects(service.unlinkProposal("tkf_0", "org_b"), /not found/i);
  const free = await service.unlinkProposal("tkf_0", "org_a");
  assert.equal(free.proposalId, null);
  assert.equal(plans[0]!.proposalId, null);
  assert.ok(moved.includes("sessions-back"));
});

test("a take-off is deleted with its measurements, but never while a proposal holds it", async () => {
  const { service, rows, moved } = harness([{}, { proposal_id: "prop_1" }]);
  await assert.rejects(service.remove("tkf_0", "org_b"), /not found/i);
  await assert.rejects(service.remove("tkf_1", "org_a"), /unlink it first/i);
  await service.remove("tkf_0", "org_a");
  assert.deepEqual(rows.map((r) => r.id), ["tkf_1"]);
  assert.deepEqual(moved, ["sessions-deleted"]);
});
