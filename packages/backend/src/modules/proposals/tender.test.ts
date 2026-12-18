import assert from "node:assert/strict";
import { test } from "node:test";
import { attentionItems, type AttentionFacts } from "./attention.ts";
import { basisOf, manifestHash, manifestOf } from "./basis.ts";
import { inView } from "./proposal-list-repository.ts";
import { bidDecisionProblem, earliestToday, isCalendarDay } from "./tender-service.ts";
import type { BasisConfirmationRow, Proposal, ProposalPlan, ProposalStatus } from "./types.ts";

// The tender rules that need no database: what a bid decision must carry,
// which list a tender sits in, when a document basis counts as changed, and
// what the attention queue says for a given set of facts.

const NOW = new Date("2026-12-18T10:00:00.000Z");

test("a hold needs a reason and a review date that is not in the past; a decline needs a reason", () => {
  assert.equal(bidDecisionProblem({ decision: "pursue" }, NOW), null);
  assert.match(bidDecisionProblem({ decision: "decline" }, NOW) ?? "", /reason/i);
  assert.match(bidDecisionProblem({ decision: "decline", reason: "   " }, NOW) ?? "", /reason/i);
  assert.equal(bidDecisionProblem({ decision: "decline", reason: "No capacity until March" }, NOW), null);
  assert.match(bidDecisionProblem({ decision: "hold", reviewOn: "2026-12-20" }, NOW) ?? "", /reason/i);
  assert.match(bidDecisionProblem({ decision: "hold", reason: "Waiting for drawings" }, NOW) ?? "", /date/i);
  assert.match(bidDecisionProblem({ decision: "hold", reason: "Waiting", reviewOn: "2026-12-10" }, NOW) ?? "", /today or later/i);
  assert.match(bidDecisionProblem({ decision: "hold", reason: "Waiting", reviewOn: "2026-02-31" }, NOW) ?? "", /today or later/i);
  assert.equal(bidDecisionProblem({ decision: "hold", reason: "Waiting for drawings", reviewOn: "2026-12-18" }, NOW), null);
});

test("a review date typed late in the evening west of Greenwich is still today", () => {
  // 01:00 UTC on the 19th is 20:00 on the 18th in New York: the 18th is a valid "today" there.
  const lateEvening = new Date("2026-12-19T01:00:00.000Z");
  assert.equal(earliestToday(lateEvening), "2026-12-18");
  assert.equal(bidDecisionProblem({ decision: "hold", reason: "Waiting", reviewOn: "2026-12-18" }, lateEvening), null);
  assert.ok(isCalendarDay("2028-02-29"));
  assert.ok(!isCalendarDay("2027-02-29"));
});

test("each tender sits in the list its decision and status put it in", () => {
  const at = (status: ProposalStatus, bidDecision: Proposal["bidDecision"]) => ({ status, bidDecision });
  assert.ok(inView("undecided", at("New", null)));
  assert.ok(!inView("undecided", at("Lost", null)), "a lost tender no longer waits for a decision");
  assert.ok(inView("active", at("Preparing", "pursue")));
  assert.ok(!inView("active", at("Sent", "pursue")));
  assert.ok(inView("sent", at("Sent", "pursue")));
  assert.ok(inView("won", at("Converted", "pursue")));
  assert.ok(inView("closed", at("New", "decline")));
  assert.ok(inView("closed", at("Preparing", "hold")));
  assert.ok(inView("closed", at("Expired", "pursue")));
  assert.ok(!inView("closed", at("Preparing", "pursue")));
});

const plan = (id: string, over: Partial<ProposalPlan> = {}): ProposalPlan => ({
  id, proposalId: "prop_1", takeoffId: null, fileId: `file_${id}`, fileName: `${id}.pdf`, sizeBytes: 10, mimeType: "application/pdf",
  label: null, sheetCode: null, discipline: null, revision: null, revisionStatus: "current", supersedesPlanId: null, supersededByPlanId: null,
  uploadedBy: null, uploadedByName: null, uploadedAt: "2026-12-18T00:00:00.000Z", sort: 0, kind: "drawing", issueName: null, issueDate: null,
  designStage: null, receivedOn: null, origin: null, contentSha256: `sha_${id}`, ...over,
});

const confirmationOf = (plans: ProposalPlan[]): BasisConfirmationRow => {
  const manifest = manifestOf(plans);
  return {
    id: "pbc_1", proposal_id: "prop_1", confirmed_by: "usr_1", confirmed_at: "2026-12-18T09:00:00.000Z", note: null, manifest,
    manifest_hash: manifestHash(manifest), document_count: manifest.length, confirmed_by_name: "Tunde",
  };
};

test("the document basis is none, then confirmed, then changed when the set moves", () => {
  const a = plan("plan_a", { sheetCode: "A-101", revision: "A" });
  const b = plan("plan_b");
  assert.deepEqual(basisOf(manifestOf([a, b]), null), { state: "none", currentCount: 2, confirmation: null, changes: { added: 0, removed: 0 } });

  const confirmed = confirmationOf([a, b]);
  const same = basisOf(manifestOf([b, a]), confirmed);
  assert.equal(same.state, "confirmed", "the order the documents are listed in is not a change");
  assert.equal(same.confirmation?.confirmedByName, "Tunde");

  // A-101 Rev B replaces Rev A: one document left the set and one joined it.
  const revB = plan("plan_c", { sheetCode: "A-101", revision: "B", supersedesPlanId: "plan_a" });
  const moved = basisOf(manifestOf([{ ...a, revisionStatus: "superseded" }, b, revB]), confirmed);
  assert.deepEqual([moved.state, moved.currentCount, moved.changes], ["changed", 2, { added: 1, removed: 1 }]);

  // The same plan pointing at different bytes is a change too.
  assert.equal(basisOf(manifestOf([{ ...a, contentSha256: "other" }, b]), confirmed).state, "changed");
  // A file stored before uploads were hashed is told apart by its file id.
  assert.notEqual(manifestHash(manifestOf([plan("p", { contentSha256: null, fileId: "f1" })])), manifestHash(manifestOf([plan("p", { contentSha256: null, fileId: "f2" })])));
});

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  id: "prop_1", orgId: "org_1", leadId: null, projectId: null, number: 24, numberLabel: "BP-0024", title: "Palm Court", clientName: "Ada Obi",
  clientEmail: null, clientPhone: null, location: "Ikoyi, Lagos", brief: null, status: "New", currency: "NGN", validUntil: null,
  jobProfile: "full_contract", createdBy: "usr_1", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  country: "NG", units: "metric", contractBasis: null, dueAt: null, dueTimezone: null, ownerId: "usr_1", ownerName: "Tunde", clientContact: null,
  targetTrades: [], constraints: null, bidDecision: null, bidDecisionReason: null, bidReviewOn: null, bidDecidedBy: null, bidDecidedByName: null,
  bidDecidedAt: null, ...over,
});

const facts = (over: Partial<AttentionFacts> = {}): AttentionFacts => ({
  proposal: proposal(), basis: basisOf([], null), plans: [], estimate: null, items: [], schedule: [], takeoffs: [], now: NOW, ...over,
});
const keys = (f: AttentionFacts) => attentionItems(f).map((i) => i.key);

test("a new tender waits for the bid decision, and pursuing it turns that into an invitation to price", () => {
  const fresh = attentionItems(facts());
  assert.deepEqual(fresh, [{ key: "bid_decision", severity: "blocker", count: null, blocks: "pricing", data: {} }]);
  assert.deepEqual(keys(facts({ proposal: proposal({ bidDecision: "pursue" }) })), ["start_pricing"]);
  assert.deepEqual(keys(facts({ proposal: proposal({ status: "Lost" }) })), [], "a lost tender asks for nothing");
  assert.deepEqual(keys(facts({ proposal: proposal({ bidDecision: "decline", bidDecisionReason: "No capacity" }) })), []);
});

test("a draft with lines but an unfinished payment schedule cannot be issued", () => {
  const draft = facts({
    proposal: proposal({ bidDecision: "pursue", status: "Preparing" }),
    estimate: { status: "Draft", responseMessage: null },
    items: [{ unitRate: 236500 }, { unitRate: 0 }, { unitRate: 0 }],
    schedule: [{ percent: 30 }, { percent: 60 }],
  });
  assert.deepEqual(attentionItems(draft), [
    { key: "payment_schedule", severity: "blocker", count: null, blocks: "issue", data: { total: 90 } },
    { key: "unpriced_lines", severity: "warning", count: 2, blocks: null, data: {} },
  ]);
  assert.deepEqual(keys({ ...draft, schedule: [{ percent: 30 }, { percent: 70 }] }), ["unpriced_lines"]);
  assert.deepEqual(keys({ ...draft, items: [], schedule: [] }), [], "an empty draft has nothing to schedule yet");
  assert.deepEqual(keys({ ...draft, estimate: { status: "Sent", responseMessage: null } }), [], "a sent revision is past these checks");
});

test("the due time warns inside three days and blocks once it has passed, unless the tender was set aside", () => {
  const due = (dueAt: string, over: Partial<Proposal> = {}) =>
    attentionItems(facts({ proposal: proposal({ bidDecision: "pursue", status: "Preparing", dueAt, dueTimezone: "Africa/Lagos", ...over }), estimate: { status: "Sent", responseMessage: null } }));
  assert.deepEqual(due("2026-12-30T16:00:00.000Z"), []);
  assert.deepEqual(due("2026-12-20T16:00:00.000Z"), [
    { key: "due", severity: "warning", count: null, blocks: null, data: { dueAt: "2026-12-20T16:00:00.000Z", dueTimezone: "Africa/Lagos", overdue: false } },
  ]);
  assert.deepEqual(due("2026-12-17T16:00:00.000Z").map((i) => [i.key, i.severity, i.data["overdue"]]), [["due", "blocker", true]]);
  assert.deepEqual(due("2026-12-17T16:00:00.000Z", { bidDecision: "hold", bidDecisionReason: "x", bidReviewOn: "2027-01-10" }), []);
  assert.deepEqual(due("2026-12-17T16:00:00.000Z", { status: "Sent" }), [], "a tender already with the client is not overdue");
});

test("replaced drawings, unreviewed quantities and the basis each raise their own item, blockers first", () => {
  const a = plan("plan_a", { sheetCode: "A-101", label: "Ground floor", revision: "A", revisionStatus: "superseded" });
  const b = plan("plan_b", { sheetCode: "A-101", label: "Ground floor", revision: "B", supersedesPlanId: "plan_a" });
  const items = attentionItems(facts({
    proposal: proposal({ bidDecision: null }),
    plans: [a, b],
    basis: basisOf(manifestOf([a, b]), confirmationOf([{ ...a, revisionStatus: "current" }])),
    takeoffs: [
      { id: "pcs_1", planId: "plan_a", supersededBy: null, stale: { newerPlanId: "plan_b", newerRevision: "B" }, lines: { awaiting: 12 } },
      { id: "pcs_2", planId: "plan_b", supersededBy: null, stale: null, lines: { awaiting: 3 } },
      { id: "pcs_0", planId: "plan_a", supersededBy: "pcs_1", stale: { newerPlanId: "plan_b", newerRevision: "B" }, lines: { awaiting: 40 } },
    ],
  }));
  assert.deepEqual(items.map((i) => [i.key, i.severity, i.count]), [
    ["bid_decision", "blocker", null],
    ["basis_changed", "warning", null],
    ["stale_takeoffs", "warning", 1],
    ["unreviewed_quantities", "warning", 15],
  ]);
  assert.deepEqual(items[1]!.data, { added: 1, removed: 1 });
  assert.deepEqual(items[2]!.data, { sheets: [{ sessionId: "pcs_1", sheetCode: "A-101", label: "Ground floor", fromRevision: "A", toRevision: "B" }] });
});

test("the hold review, the client's request, the expiry and the handoff each appear when their moment comes", () => {
  assert.deepEqual(
    attentionItems(facts({ proposal: proposal({ bidDecision: "hold", bidDecisionReason: "Waiting for drawings", bidReviewOn: "2026-12-18" }) })),
    [{ key: "hold_review", severity: "warning", count: null, blocks: null, data: { reviewOn: "2026-12-18", reason: "Waiting for drawings" } }],
  );
  assert.deepEqual(keys(facts({ proposal: proposal({ bidDecision: "hold", bidDecisionReason: "x", bidReviewOn: "2026-12-19" }) })), []);
  assert.deepEqual(
    attentionItems(facts({ proposal: proposal({ bidDecision: "pursue", status: "UnderReview" }), estimate: { status: "Sent", responseMessage: "Please omit the pool house." } })),
    [{ key: "client_changes", severity: "warning", count: null, blocks: null, data: { message: "Please omit the pool house." } }],
  );
  const sent = (validUntil: string) => attentionItems(facts({ proposal: proposal({ bidDecision: "pursue", status: "Sent", validUntil }), estimate: { status: "Sent", responseMessage: null } }));
  assert.deepEqual(sent("2027-01-31"), []);
  assert.deepEqual(sent("2026-12-20").map((i) => [i.key, i.data["expired"]]), [["expiring", false]]);
  assert.deepEqual(sent("2026-12-18").map((i) => [i.key, i.data["expired"]]), [["expiring", true]], "a date-only value lapses as its day begins, as the expiry sweep reads it");
  assert.deepEqual(keys(facts({ proposal: proposal({ bidDecision: "pursue", status: "Accepted" }), estimate: { status: "Accepted", responseMessage: null } })), ["convert"]);
  assert.deepEqual(keys(facts({ proposal: proposal({ bidDecision: "pursue", status: "Accepted", projectId: "prj_1" }), estimate: { status: "Accepted", responseMessage: null } })), []);
});
