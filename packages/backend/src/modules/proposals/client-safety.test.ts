import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import knexFactory, { type Knex } from "knex";
import { convertProposalToProject } from "./convert-to-project.ts";
import { toClientView } from "./public-view.ts";
import { proposalsRepository } from "./repository.ts";
import type { Estimate, EstimateItem, PackSection, PaymentScheduleItem, Proposal } from "./types.ts";

// What a client's browser receives, and what an accepted offer becomes. The
// first test needs no database. The conversion tests are claims about row
// locks and SQL, so they run only against a throwaway migrated database
// (TAKEOFF_TEST_DATABASE_URL); the fixture creates and deletes an organisation.

const SECRET = "INTERNAL-ONLY";

test("the client's copy carries only the named fields", () => {
  const proposal: Proposal = {
    id: SECRET, orgId: SECRET, leadId: SECRET, projectId: SECRET, number: 12, numberLabel: "BP-0012", title: "Palm Court",
    clientName: "Ada Obi", clientEmail: SECRET, clientPhone: SECRET, location: "Ikoyi, Lagos", brief: "Fit-out",
    status: "Sent", currency: "NGN", validUntil: "2027-01-31", jobProfile: "full_contract", createdBy: SECRET,
    createdAt: SECRET, updatedAt: SECRET,
    // The tender basis and the bid decision are the contractor's own business.
    country: SECRET, units: "metric", contractBasis: "lump_sum", dueAt: SECRET, dueTimezone: SECRET, ownerId: SECRET, ownerName: SECRET,
    clientContact: SECRET, targetTrades: [SECRET], constraints: SECRET, bidDecision: "pursue", bidDecisionReason: SECRET, bidReviewOn: SECRET,
    bidDecidedBy: SECRET, bidDecidedByName: SECRET, bidDecidedAt: SECRET,
  };
  const estimate: Estimate = {
    id: SECRET, proposalId: SECRET, revisionNo: 1, revisionLabel: "Rev 1", status: "Sent", contingencyPct: 5, taxLabel: "VAT", taxPct: 7.5,
    changeNote: SECRET, subtotal: 100, taxAmount: 7.5, total: 107.5, shareToken: SECRET, sentAt: SECRET, acceptedAt: null, acceptedByName: null,
    createdAt: SECRET, updatedAt: SECRET, retentionPct: 5, retentionMode: "cash", advancePct: 30, whtPct: 5, paymentTermsDays: 14,
    defectsLiabilityDays: 180, clientVisibleDetail: "lines", acceptedIp: SECRET, acceptedUserAgent: SECRET, acceptedPdfHash: SECRET,
    snapshotFileId: SECRET, responseMessage: SECRET,
  };
  const items: EstimateItem[] = [{
    id: "eit_1", estimateId: SECRET, groupLabel: "Doors", description: "D01 door sets", descriptionHtml: null, qty: 12, unit: "nr",
    unitRate: 236500, total: 2838000, boqItemId: SECRET, takeoffSessionId: SECRET, sort: 0,
  }];
  const schedule: PaymentScheduleItem[] = [{
    id: "eps_1", estimateId: SECRET, label: "Mobilisation", percent: 30, description: null, descriptionHtml: null, sort: 0, kind: "advance",
    programmeTaskId: SECRET,
  }];
  const sections: PackSection[] = [
    { id: "pks_1", proposalId: SECRET, estimateId: SECRET, kind: "scope", bodyHtml: "<p>Scope</p>", sort: 0, origin: "manual", updatedBy: SECRET, updatedAt: SECRET },
    { id: "pks_2", proposalId: SECRET, estimateId: SECRET, kind: "risk_register" as PackSection["kind"], bodyHtml: `<p>${SECRET}</p>`, sort: 1, origin: "manual", updatedBy: SECRET, updatedAt: SECRET },
  ];

  const view = toClientView(proposal, "full_contract", estimate, items, schedule, sections);

  assert.ok(!JSON.stringify(view).includes(SECRET), "an internal value reached the client's copy");
  assert.deepEqual(Object.keys(view.proposal).sort(), ["brief", "clientName", "currency", "jobProfile", "location", "numberLabel", "title", "validUntil"]);
  assert.deepEqual(Object.keys(view.estimate.items[0]!).sort(), ["description", "descriptionHtml", "groupLabel", "id", "qty", "total", "unit", "unitRate"]);
  assert.deepEqual(Object.keys(view.estimate.schedule[0]!).sort(), ["description", "descriptionHtml", "id", "kind", "label", "percent"]);
  assert.deepEqual(view.sections, [{ id: "pks_1", kind: "scope", bodyHtml: "<p>Scope</p>" }]);
  assert.equal(view.estimate.total, 107.5);
});

test("grouped detail hides the lines behind one sum per group", () => {
  const base = { estimateId: "e", descriptionHtml: null, unit: "nr", boqItemId: null, takeoffSessionId: null };
  const items: EstimateItem[] = [
    { ...base, id: "a", groupLabel: "Doors", description: "D01", qty: 12, unitRate: 10, total: 120, sort: 0 },
    { ...base, id: "b", groupLabel: "Doors", description: "D02", qty: 2, unitRate: 40, total: 80, sort: 1 },
  ];
  const estimate = { clientVisibleDetail: "groups" } as Estimate;
  const view = toClientView({} as Proposal, "full_contract", estimate, items, [], []);
  assert.equal(view.estimate.items.length, 1);
  assert.deepEqual({ description: view.estimate.items[0]!.description, total: view.estimate.items[0]!.total, qty: view.estimate.items[0]!.qty }, { description: "Doors", total: 200, qty: 1 });
});

const TEST_DATABASE_URL = process.env["TAKEOFF_TEST_DATABASE_URL"] ?? "";
const NEEDS_DB = TEST_DATABASE_URL ? undefined : "requires isolated DB: set TAKEOFF_TEST_DATABASE_URL to a throwaway migrated database";

interface Fixture { orgId: string; userId: string; proposalId: string; acceptedId: string; draftId: string }
let db: Knex | null = null;
let fixture: Fixture | null = null;
const quiet = { warn() {}, error() {}, info() {}, debug() {} } as never;

before(async () => {
  if (!TEST_DATABASE_URL) return;
  db = knexFactory({ client: "pg", connection: TEST_DATABASE_URL, pool: { min: 1, max: 6 } });
  const tag = randomUUID().slice(0, 8);
  const ids: Fixture = { orgId: `org_${tag}`, userId: `usr_${tag}`, proposalId: `prop_${tag}`, acceptedId: `est_a_${tag}`, draftId: `est_d_${tag}` };
  await db("user").insert({ id: ids.userId, name: `Convert ${tag}`, email: `convert-${tag}@example.test`, emailVerified: true });
  await db("organization").insert({ id: ids.orgId, name: `Convert ${tag}`, slug: `convert-${tag}` });
  await db("proposals").insert({
    id: ids.proposalId, org_id: ids.orgId, number: 1, title: `Palm Court ${tag}`, client_name: "Ada Obi", status: "Accepted", currency: "NGN", created_by: ids.userId,
  });
  await db("estimates").insert([
    { id: ids.acceptedId, proposal_id: ids.proposalId, revision_no: 1, status: "Accepted", subtotal: 11000000, total: 11000000, accepted_at: new Date().toISOString(), accepted_by_name: "Ada Obi" },
    // Opened after the client accepted: never the agreed price.
    { id: ids.draftId, proposal_id: ids.proposalId, revision_no: 2, status: "Draft", subtotal: 99, total: 99, change_note: "what if" },
  ]);
  await db("estimate_items").insert([
    { id: `eit_a_${tag}`, estimate_id: ids.acceptedId, group_label: "Finishes", description: "D01 door sets", qty: 12, unit: "nr", unit_rate: 236500, total: 2838000, sort: 0 },
    { id: `eit_d_${tag}`, estimate_id: ids.draftId, group_label: "Finishes", description: "Draft line", qty: 1, unit: "sum", unit_rate: 99, total: 99, sort: 0 },
  ]);
  fixture = ids;
});

after(async () => {
  if (!db) return;
  if (fixture) {
    await db("proposals").where({ id: fixture.proposalId }).delete();
    await db("projects").where({ organization_id: fixture.orgId }).delete();
    await db("organization").where({ id: fixture.orgId }).delete();
    await db("user").where({ id: fixture.userId }).delete();
  }
  await db.destroy();
  db = null;
});

test("two conversions at once create one project, from the accepted revision", { skip: NEEDS_DB }, async () => {
  assert.ok(db && fixture);
  const { orgId, userId, proposalId, acceptedId } = fixture;
  const run = () =>
    convertProposalToProject(
      { db: db!, repo: proposalsRepository(db!), log: quiet },
      { proposalId, orgId, user: { id: userId, name: "Convert", email: "convert@example.test" }, include: { client: false } },
    );

  const results = await Promise.all([run(), run(), run()]);

  assert.equal(results.filter((r) => r.created).length, 1, "exactly one call creates the project");
  assert.equal(new Set(results.map((r) => r.projectId)).size, 1, "every call answers with the same project");
  const projects = await db("projects").where({ organization_id: orgId }).select("id", "estimate_id", "budget_total");
  assert.equal(projects.length, 1);
  assert.equal(projects[0].estimate_id, acceptedId, "the project is built from the revision the client accepted");
  assert.equal(Number(projects[0].budget_total), 11000000);

  const again = await run();
  assert.deepEqual({ created: again.created, projectId: again.projectId }, { created: false, projectId: projects[0].id });
});
