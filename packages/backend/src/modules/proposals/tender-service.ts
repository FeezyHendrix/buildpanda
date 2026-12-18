import type { Knex } from "knex";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { basisOf, manifestHash, manifestOf } from "./basis.ts";
import { proposalsRepository, type ProposalsRepository } from "./repository.ts";
import type {
  Basis,
  BidDecisionInput,
  CreateProposalPlanInput,
  DuplicateDocumentDetails,
  PlanMetadata,
  Proposal,
  ProposalPlan,
  ProposalPlanRow,
  ProposalRow,
  ProposalStatus,
  RevisionDecisionDetails,
  TenderPatch,
} from "./types.ts";

// The tender side of a proposal: its basis, the decision to pursue it, the
// documents registered on it and the set the QS confirmed. Each write here is
// one transaction holding the proposal's row lock, with its event, so the
// record and its audit line land together or not at all.

const WITH_CLIENT: ProposalStatus[] = ["Sent", "Accepted", "Converted"];
const TENDER_KEYS = ["country", "units", "contractBasis", "dueAt", "dueTimezone", "ownerId", "clientContact", "targetTrades", "constraints"] as const;

type ProposalPatch = Parameters<ProposalsRepository["updateProposal"]>[2];

const blank = (value: string | null | undefined): string | null => value?.trim() || null;

/** Only a tender the contractor decided to pursue is priced. Every path that opens priced work asks here. */
export function assertPursued(proposal: Pick<ProposalRow, "bid_decision"> | null | undefined): void {
  if (proposal?.bid_decision !== "pursue") throw new BadRequestError("Record a decision to pursue this estimate before pricing it.");
}

/** A real calendar day written YYYY-MM-DD (so not 2026-02-31). */
export function isCalendarDay(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * The earliest date that is still "today" somewhere. A review date is typed in
 * the QS's own day, which the server cannot know, so only a date that is in
 * the past everywhere is refused.
 */
export function earliestToday(now = new Date()): string {
  return new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** What a bid decision must carry, or the sentence that says what is missing. */
export function bidDecisionProblem(input: BidDecisionInput, now = new Date()): string | null {
  const reason = blank(input.reason);
  if (input.decision === "decline" && !reason) return "Give the reason for declining this estimate.";
  if (input.decision === "hold") {
    if (!reason) return "Give the reason for putting this estimate on hold.";
    if (!input.reviewOn) return "Choose the date to review this decision.";
    if (!isCalendarDay(input.reviewOn) || input.reviewOn < earliestToday(now)) return "The review date must be today or later.";
  }
  return null;
}

function validTimezone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function cleanMetadata(input: PlanMetadata): PlanMetadata {
  const out: PlanMetadata = {};
  if (input.kind !== undefined) out.kind = input.kind;
  if (input.issueName !== undefined) out.issueName = blank(input.issueName);
  if (input.issueDate !== undefined) out.issueDate = blank(input.issueDate);
  if (input.designStage !== undefined) out.designStage = blank(input.designStage);
  if (input.receivedOn !== undefined) out.receivedOn = blank(input.receivedOn);
  if (input.origin !== undefined) out.origin = blank(input.origin);
  return out;
}

export function tenderService(db: Knex) {
  async function locked<T>(proposalId: string, orgId: string, work: (repo: ProposalsRepository, row: ProposalRow) => Promise<T>): Promise<T> {
    return db.transaction(async (trx) => {
      const repo = proposalsRepository(trx);
      const row = await repo.lockProposal(proposalId, orgId);
      if (!row) throw new NotFoundError("Proposal");
      return work(repo, row);
    });
  }

  async function read(repo: ProposalsRepository, proposalId: string, orgId: string): Promise<Proposal> {
    const row = await repo.getById(proposalId, orgId);
    if (!row) throw new NotFoundError("Proposal");
    return repo.toProposal(row);
  }

  return {
    /**
     * Edits a proposal's own fields. A change to the tender basis (due time,
     * contract, units, responsible person and the rest) is logged by field.
     */
    async updateProposal(proposalId: string, orgId: string, userId: string, patch: ProposalPatch): Promise<Proposal> {
      const next: ProposalPatch = { ...patch };
      if (next.dueAt != null) {
        if (Number.isNaN(Date.parse(next.dueAt))) throw new BadRequestError("The due time is not a valid date and time.");
        next.dueAt = new Date(next.dueAt).toISOString();
      }
      if (next.dueTimezone != null && !validTimezone(next.dueTimezone)) throw new BadRequestError("The time zone is not recognised.");
      if (next.country !== undefined) next.country = next.country.toUpperCase();
      if (next.clientContact !== undefined) next.clientContact = blank(next.clientContact);
      if (next.constraints !== undefined) next.constraints = blank(next.constraints);
      if (next.targetTrades !== undefined) next.targetTrades = [...new Set(next.targetTrades.map((t) => t.trim()).filter(Boolean))];

      return locked(proposalId, orgId, async (repo) => {
        const before = await read(repo, proposalId, orgId);
        if (next.ownerId && next.ownerId !== before.ownerId && !(await repo.isOrgMember(orgId, next.ownerId))) {
          throw new BadRequestError("The responsible person must be a member of this company.");
        }
        await repo.updateProposal(proposalId, orgId, next);
        const after = await read(repo, proposalId, orgId);
        const fields = TENDER_KEYS.filter((key) => next[key as keyof TenderPatch] !== undefined && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
        if (fields.length > 0) await repo.logEvent(proposalId, "tender_updated", userId, { fields });
        return after;
      });
    },

    /** Records whether the contractor pursues, holds or declines the tender. Does not move its status. */
    async decideBid(proposalId: string, orgId: string, userId: string, input: BidDecisionInput): Promise<Proposal> {
      const problem = bidDecisionProblem(input);
      if (problem) throw new BadRequestError(problem);
      const reason = blank(input.reason);
      const reviewOn = input.decision === "hold" ? input.reviewOn! : null;

      return locked(proposalId, orgId, async (repo, row) => {
        if (WITH_CLIENT.includes(row.status)) {
          throw new BadRequestError("This estimate is already with the client, so the decision cannot change.");
        }
        // Saying the same thing twice is not a second decision.
        const unchanged = row.bid_decision === input.decision && (row.bid_decision_reason ?? null) === reason && (row.bid_review_on ?? null) === reviewOn;
        if (!unchanged) {
          await repo.setBidDecision(proposalId, { decision: input.decision, reason, reviewOn, decidedBy: userId, decidedAt: new Date().toISOString() });
          await repo.logEvent(proposalId, "bid_decision", userId, { decision: input.decision, reason, reviewOn, previous: row.bid_decision ?? null });
        }
        return read(repo, proposalId, orgId);
      });
    },

    /**
     * Registers an uploaded file on the proposal. The server never decides
     * that one document replaces another: the same bytes are reported as a
     * duplicate, and a sheet number that is already current asks for a
     * decision, which comes back as `replaces`.
     */
    async registerDocument(
      proposalId: string,
      orgId: string,
      userId: string,
      input: CreateProposalPlanInput,
      contentSha256: string | null,
    ): Promise<ProposalPlan[]> {
      const sheetCode = blank(input.sheetCode);
      const metadata = cleanMetadata(input);
      for (const day of [metadata.issueDate, metadata.receivedOn]) {
        if (day && !isCalendarDay(day)) throw new BadRequestError("Dates must be real calendar days.");
      }

      return locked(proposalId, orgId, async (repo) => {
        if (contentSha256 && input.allowDuplicate !== true) {
          const twin = await repo.findPlanByContentHash(proposalId, contentSha256);
          if (twin) {
            const details: DuplicateDocumentDetails = {
              reason: "duplicate_document",
              existingPlanId: twin.id,
              existingLabel: twin.label,
              existingSheetCode: twin.sheet_code,
              existingRevision: twin.revision,
              existingFileName: twin.file_name,
            };
            throw new ConflictError("This file is already in the register.", details);
          }
        }

        let replaced: ProposalPlanRow | null = null;
        if (typeof input.replaces === "string") {
          replaced = await repo.getProposalPlan(input.replaces, proposalId);
          if (!replaced || replaced.revision_status !== "current") {
            throw new BadRequestError("The document to replace is not a current document of this estimate.");
          }
        } else if (input.replaces === undefined && sheetCode) {
          const candidate = await repo.findCurrentPlanBySheetCode(proposalId, sheetCode);
          if (candidate) {
            const details: RevisionDecisionDetails = {
              reason: "revision_decision_needed",
              candidatePlanId: candidate.id,
              candidateLabel: candidate.label,
              candidateSheetCode: candidate.sheet_code,
              candidateRevision: candidate.revision,
              candidateFileName: candidate.file_name,
              candidateUploadedAt: new Date(candidate.uploaded_at).toISOString(),
            };
            throw new ConflictError("A sheet with this number is already in the register.", details);
          }
        }

        const planId = generateId("plan");
        const revision = blank(input.revision);
        await repo.insertPlan({
          id: planId,
          proposalId,
          fileId: input.fileId,
          label: blank(input.label),
          sheetCode,
          discipline: input.discipline ?? null,
          revision,
          uploadedBy: userId,
          sort: await repo.countProposalPlans(proposalId),
          metadata,
        });
        if (replaced) await repo.supersedePlan(replaced.id, planId);
        await repo.logEvent(proposalId, "document_added", userId, { planId, kind: metadata.kind ?? "drawing", sheetCode, revision, sha256: contentSha256 });
        if (replaced) await repo.logEvent(proposalId, "document_superseded", userId, { planId, supersededPlanId: replaced.id });
        return repo.listPlans(proposalId);
      });
    },

    async getBasis(proposalId: string, orgId: string): Promise<Basis> {
      const repo = proposalsRepository(db);
      if (!(await repo.getById(proposalId, orgId))) throw new NotFoundError("Proposal");
      const [plans, latest] = await Promise.all([repo.listPlans(proposalId), repo.latestBasisConfirmation(proposalId)]);
      return basisOf(manifestOf(plans), latest);
    },

    /** The QS states that the current documents are what the tender is priced on; the set is frozen as a manifest. */
    async confirmBasis(proposalId: string, orgId: string, userId: string, note?: string): Promise<Basis> {
      // The lock is the one document intake takes, so the set cannot change under the confirmation.
      return locked(proposalId, orgId, async (repo) => {
        const manifest = manifestOf(await repo.listPlans(proposalId));
        if (manifest.length === 0) throw new BadRequestError("Add a document before confirming the basis.");
        const id = generateId("pbc");
        await repo.insertBasisConfirmation({ id, proposalId, confirmedBy: userId, note: blank(note), manifest, manifestHash: manifestHash(manifest) });
        await repo.logEvent(proposalId, "basis_confirmed", userId, { confirmationId: id, documentCount: manifest.length });
        return basisOf(manifest, await repo.latestBasisConfirmation(proposalId));
      });
    },
  };
}

export type TenderService = ReturnType<typeof tenderService>;
