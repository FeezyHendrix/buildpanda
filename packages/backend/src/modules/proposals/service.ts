import type { ProposalsRepository } from "./repository.ts";
import type { EstimateItemsService } from "./estimate-items-service.ts";
import { basisOf, manifestOf } from "./basis.ts";
import { assertPursued } from "./tender-service.ts";
import type {
  CreateProposalInput,
  CreateEstimateItemInput,
  UpdateProposalPlanInput,
} from "./types.ts";
import { generateId } from "../../lib/ids.ts";
import { BadRequestError, NotFoundError } from "../../lib/errors.ts";

// `estimates` is the transaction-bound seam that owns every write to an
// estimate's lines, meta and status. This service never writes them directly:
// doing so would step outside the estimate's row lock.
export function proposalsService(repo: ProposalsRepository, estimates: EstimateItemsService) {
  /**
   * Opens a tender. It starts undecided, unless the act that opens it is
   * already pricing it (from a template, from a take-off): then
   * `impliedPursueReason` records the decision to pursue with the proposal.
   */
  async function createProposal(
    orgId: string,
    userId: string,
    input: CreateProposalInput,
    impliedPursueReason?: string,
  ) {
    const number = await repo.allocateNumber(orgId);
    const created = await repo.insertProposal({
      id: generateId("prop"),
      orgId,
      number,
      title: input.title,
      clientName: input.clientName,
      clientEmail: input.clientEmail,
      clientPhone: input.clientPhone,
      location: input.location,
      brief: input.brief,
      currency: input.currency ?? "NGN",
      validUntil: input.validUntil,
      leadId: input.leadId,
      jobProfile: input.jobProfile,
      createdBy: userId,
      pursue: impliedPursueReason ? { reason: impliedPursueReason } : undefined,
    });
    // Read back so the answer carries the name of the person responsible.
    const row = await repo.getById(created.id, orgId);
    return row ? repo.toProposal(row) : created;
  }

  async function updatePlan(proposalId: string, orgId: string, planId: string, input: UpdateProposalPlanInput) {
    const proposal = await repo.getById(proposalId, orgId);
    if (!proposal) throw new NotFoundError("Proposal");
    const text = (value: string | null | undefined) => (value === undefined ? undefined : value?.trim() || null);
    const updated = await repo.updatePlan(planId, proposalId, {
      label: text(input.label),
      sheetCode: text(input.sheetCode),
      discipline: input.discipline,
      revision: text(input.revision),
      kind: input.kind,
      issueName: text(input.issueName),
      issueDate: text(input.issueDate),
      designStage: text(input.designStage),
      receivedOn: text(input.receivedOn),
      origin: text(input.origin),
    });
    if (updated === 0) throw new NotFoundError("Plan");
    return repo.listPlans(proposalId);
  }

  async function getWorkspace(proposalId: string, orgId: string) {
    const row = await repo.getById(proposalId, orgId);
    if (!row) return null;
    const proposal = repo.toProposal(row);
    const [activeEstimate, events, plans, confirmed] = await Promise.all([
      repo.getActiveEstimate(proposalId),
      repo.listEvents(proposalId),
      repo.listPlans(proposalId),
      repo.latestBasisConfirmation(proposalId),
    ]);
    const basis = basisOf(manifestOf(plans), confirmed);

    if (activeEstimate) {
      const [items, schedule] = await Promise.all([
        repo.getItems(activeEstimate.id),
        repo.getSchedule(activeEstimate.id),
      ]);
      return { proposal, estimate: { ...activeEstimate, items, schedule }, events, basis };
    }
    return { proposal, estimate: null, events, basis };
  }

  async function createEstimateRevision(
    proposalId: string,
    orgId: string,
    userId: string,
    opts: { changeNote?: string; orgTaxLabel?: string; orgTaxPct?: number },
  ) {
    const row = await repo.getById(proposalId, orgId);
    if (!row) throw new NotFoundError("Proposal");

    // Superseding the last revision and opening the next are one transition:
    // held under the proposal's revision locks so two concurrent callers cannot
    // both read the same revision number and both claim to supersede.
    return estimates.withProposalEstimatesLock(proposalId, async (ctx) => {
      // Only a tender the contractor decided to pursue is priced. Read under
      // the proposal's lock, so a decision changing at this moment is seen.
      assertPursued(await ctx.proposals.lockProposal(proposalId, orgId));
      const existing = await ctx.proposals.getActiveEstimate(proposalId);
      const revisionNo = existing ? existing.revisionNo + 1 : 1;

      if (revisionNo > 1) {
        if (!opts.changeNote?.trim()) {
          throw new BadRequestError("A change note is required when creating a new revision.");
        }
        // Supersede previous Sent revision (Draft revisions are just replaced)
        await ctx.proposals.supersedePreviousSentEstimate(proposalId);
      }

      const estimate = await ctx.proposals.insertEstimate({
        id: generateId("est"),
        proposalId,
        revisionNo,
        taxLabel: opts.orgTaxLabel ?? "VAT",
        taxPct: opts.orgTaxPct ?? 0,
        changeNote: opts.changeNote,
      });

      await ctx.proposals.logEvent(proposalId, "estimate_drafted", userId, { revisionNo });

      // Update proposal to "Preparing" if it was "New"
      if (row.status === "New") {
        await ctx.proposals.updateProposal(proposalId, orgId, { status: "Preparing" });
      }

      return estimate;
    });
  }

  async function saveEstimateItems(
    estimateId: string,
    proposalId: string,
    orgId: string,
    items: CreateEstimateItemInput[],
  ) {
    return estimates.saveEstimateItems(estimateId, proposalId, orgId, items);
  }

  async function updateEstimateMeta(
    estimateId: string,
    proposalId: string,
    orgId: string,
    patch: { contingencyPct?: number; taxLabel?: string; taxPct?: number },
  ) {
    await estimates.updateEstimateMeta(estimateId, proposalId, orgId, patch);
  }

  return {
    createProposal,
    updatePlan,
    getWorkspace,
    createEstimateRevision,
    saveEstimateItems,
    updateEstimateMeta,
  };
}

export type ProposalsService = ReturnType<typeof proposalsService>;
