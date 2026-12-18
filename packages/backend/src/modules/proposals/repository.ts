// Composition facade for the proposals data access. The proposal record and
// its BOQ live here; estimates, their priced lines, the activity trail and the
// plans are domain-scoped siblings spread into the same flat shape every
// caller already depends on.
import type { Knex } from "knex";
import { generateId } from "../../lib/ids.ts";
import { plansRepository } from "./plans-repository.ts";
import { estimateItemsRepository } from "./estimate-items-repository.ts";
import { estimatesRepository } from "./estimates-repository.ts";
import { proposalCommentsRepository } from "./proposal-comments-repository.ts";
import { proposalListRepository } from "./proposal-list-repository.ts";
import { tenderRepository } from "./tender-repository.ts";
import type {
  Proposal,
  ProposalRow,
  ProposalStatus,
  JobProfile,
  TenderPatch,
  ProposalBoqItem,
  ProposalBoqItemRow,
  CreateBoqItemInput,
} from "./types.ts";

export { estimateItemsRepository } from "./estimate-items-repository.ts";
export { estimatesRepository } from "./estimates-repository.ts";
export { proposalCommentsRepository } from "./proposal-comments-repository.ts";
export type { EstimateItemsRepository } from "./estimate-items-repository.ts";
export type { EstimatesRepository } from "./estimates-repository.ts";
export type { Comment, ProposalCommentsRepository } from "./proposal-comments-repository.ts";

function toProposal(row: ProposalRow): Proposal {
  return {
    id: row.id,
    orgId: row.org_id,
    leadId: row.lead_id,
    projectId: row.project_id,
    number: row.number,
    numberLabel: `BP-${String(row.number).padStart(4, "0")}`,
    title: row.title,
    clientName: row.client_name,
    clientEmail: row.client_email,
    clientPhone: row.client_phone,
    location: row.location,
    brief: row.brief,
    status: row.status,
    currency: row.currency,
    validUntil: row.valid_until,
    jobProfile: row.job_profile ?? "full_contract",
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    country: row.country ?? null,
    units: row.units ?? "metric",
    contractBasis: row.contract_basis ?? null,
    dueAt: row.due_at ? new Date(row.due_at).toISOString() : null,
    dueTimezone: row.due_timezone ?? null,
    ownerId: row.owner_id ?? null,
    ownerName: row.owner_name ?? null,
    clientContact: row.client_contact ?? null,
    targetTrades: row.target_trades ?? [],
    constraints: row.constraints ?? null,
    bidDecision: row.bid_decision ?? null,
    bidDecisionReason: row.bid_decision_reason ?? null,
    bidReviewOn: row.bid_review_on ?? null,
    bidDecidedBy: row.bid_decided_by ?? null,
    bidDecidedByName: row.bid_decided_by_name ?? null,
    bidDecidedAt: row.bid_decided_at ? new Date(row.bid_decided_at).toISOString() : null,
  };
}

export function proposalsRepository(db: Knex) {
  // --- Proposals ---

  async function nextNumber(orgId: string, trx: Knex.Transaction): Promise<number> {
    const row = await trx<ProposalRow>("proposals")
      .where({ org_id: orgId })
      .max<{ max: number | null }[]>("number as max")
      .first();
    return (row?.max ?? 0) + 1;
  }

  async function insertProposal(data: {
    id: string;
    orgId: string;
    number: number;
    title: string;
    clientName: string;
    clientEmail?: string;
    clientPhone?: string;
    location?: string;
    brief?: string;
    currency: string;
    validUntil?: string;
    leadId?: string;
    jobProfile?: JobProfile;
    createdBy: string;
    /** Set when the act that opens the tender is already pricing it (a template, a take-off): the decision is implied. */
    pursue?: { reason: string };
  }): Promise<Proposal> {
    return db.transaction(async (trx) => {
      const number = data.number;
      const now = new Date().toISOString();
      const rows = await trx<ProposalRow>("proposals")
        .insert({
          id: data.id,
          org_id: data.orgId,
          number,
          title: data.title,
          client_name: data.clientName,
          client_email: data.clientEmail ?? null,
          client_phone: data.clientPhone ?? null,
          location: data.location ?? null,
          brief: data.brief ?? null,
          currency: data.currency,
          valid_until: data.validUntil ?? null,
          lead_id: data.leadId ?? null,
          job_profile: data.jobProfile ?? "full_contract",
          created_by: data.createdBy,
          // Whoever opens a tender is responsible for it until someone else is named.
          owner_id: data.createdBy,
          ...(data.pursue
            ? { bid_decision: "pursue" as const, bid_decision_reason: data.pursue.reason, bid_decided_by: data.createdBy, bid_decided_at: now }
            : {}),
        })
        .returning("*");
      await trx("proposal_events").insert({
        id: `evt_${Date.now()}`,
        proposal_id: data.id,
        type: "created",
        actor: data.createdBy,
        metadata: null,
      });
      if (data.pursue) {
        await trx("proposal_events").insert({
          id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          proposal_id: data.id,
          type: "bid_decision",
          actor: data.createdBy,
          metadata: { decision: "pursue", reason: data.pursue.reason, previous: null, implied: true },
        });
      }
      return toProposal(rows[0]!);
    });
  }

  async function allocateNumber(orgId: string): Promise<number> {
    return db.transaction((trx) => nextNumber(orgId, trx));
  }

  // Read with the two names the tender shows: who is responsible, who decided.
  async function getById(id: string, orgId: string): Promise<ProposalRow | null> {
    const row = await db<ProposalRow>("proposals as p")
      .leftJoin("user as ow", "ow.id", "p.owner_id")
      .leftJoin("user as bd", "bd.id", "p.bid_decided_by")
      .where({ "p.id": id, "p.org_id": orgId })
      .first("p.*", "ow.name as owner_name", "bd.name as bid_decided_by_name");
    return (row as ProposalRow | undefined) ?? null;
  }

  async function updateProposal(id: string, orgId: string, patch: Partial<{
    title: string;
    clientName: string;
    clientEmail: string | null;
    clientPhone: string | null;
    location: string | null;
    brief: string | null;
    status: ProposalStatus;
    currency: string;
    validUntil: string | null;
    jobProfile: JobProfile;
  }> & TenderPatch): Promise<ProposalRow | null> {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) dbPatch["title"] = patch.title;
    if (patch.clientName !== undefined) dbPatch["client_name"] = patch.clientName;
    if (patch.clientEmail !== undefined) dbPatch["client_email"] = patch.clientEmail;
    if (patch.clientPhone !== undefined) dbPatch["client_phone"] = patch.clientPhone;
    if (patch.location !== undefined) dbPatch["location"] = patch.location;
    if (patch.brief !== undefined) dbPatch["brief"] = patch.brief;
    if (patch.status !== undefined) dbPatch["status"] = patch.status;
    if (patch.currency !== undefined) dbPatch["currency"] = patch.currency;
    if (patch.validUntil !== undefined) dbPatch["valid_until"] = patch.validUntil;
    if (patch.jobProfile !== undefined) dbPatch["job_profile"] = patch.jobProfile;
    if (patch.country !== undefined) dbPatch["country"] = patch.country;
    if (patch.units !== undefined) dbPatch["units"] = patch.units;
    if (patch.contractBasis !== undefined) dbPatch["contract_basis"] = patch.contractBasis;
    if (patch.dueAt !== undefined) dbPatch["due_at"] = patch.dueAt;
    if (patch.dueTimezone !== undefined) dbPatch["due_timezone"] = patch.dueTimezone;
    if (patch.ownerId !== undefined) dbPatch["owner_id"] = patch.ownerId;
    if (patch.clientContact !== undefined) dbPatch["client_contact"] = patch.clientContact;
    if (patch.targetTrades !== undefined) dbPatch["target_trades"] = JSON.stringify(patch.targetTrades);
    if (patch.constraints !== undefined) dbPatch["constraints"] = patch.constraints;
    await db("proposals").where({ id, org_id: orgId }).update(dbPatch);
    return getById(id, orgId);
  }

  async function deleteProposal(id: string, orgId: string): Promise<void> {
    await db("proposals").where({ id, org_id: orgId }).del();
  }

  // --- Proposal BOQ ---

  async function listBoqItems(proposalId: string): Promise<ProposalBoqItem[]> {
    const rows = await db<ProposalBoqItemRow>("proposal_boq_items")
      .where({ proposal_id: proposalId })
      .orderBy("sort", "asc");
    return rows.map((r) => ({
      id: r.id,
      proposalId: r.proposal_id,
      groupLabel: r.group_label,
      description: r.description,
      descriptionHtml: r.description_html,
      qty: Number(r.qty),
      unit: r.unit,
      sort: r.sort,
    }));
  }

  async function replaceBoqItems(
    proposalId: string,
    items: CreateBoqItemInput[],
  ): Promise<void> {
    await db.transaction(async (trx) => {
      await trx("proposal_boq_items").where({ proposal_id: proposalId }).delete();
      if (items.length === 0) return;
      const rows = items.map((item, idx) => ({
        id: generateId("boq"),
        proposal_id: proposalId,
        group_label: item.groupLabel,
        description: item.description,
        description_html: item.descriptionHtml ?? null,
        qty: item.qty,
        unit: item.unit,
        sort: item.sort ?? idx,
      }));
      await trx("proposal_boq_items").insert(rows);
    });
  }

  return {
    allocateNumber,
    insertProposal,
    ...proposalListRepository(db),
    ...tenderRepository(db),
    getById,
    updateProposal,
    deleteProposal,
    ...proposalCommentsRepository(db),
    ...estimatesRepository(db),
    ...estimateItemsRepository(db),
    toProposal,
    ...plansRepository(db),
    listBoqItems,
    replaceBoqItems,
  };
}

export type ProposalsRepository = ReturnType<typeof proposalsRepository>;
