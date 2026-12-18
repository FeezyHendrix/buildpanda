import type { Knex } from "knex";
import { NotFoundError } from "../../lib/errors.ts";
import type { ProposalsRepository } from "./repository.ts";
import type { ProposalTermsRepository } from "./terms-repository.ts";
import type { Estimate, EstimateItem, PackSection, PaymentScheduleItem, Proposal } from "./types.ts";

// What the public link returns. The client reads the scope narrative, the
// price at the detail level the contractor chose, the money terms and the
// pack prose. Drawings and the programme never leave the workspace.

export interface PublicCompany {
  name: string;
  logo: string | null;
  phone: string | null;
  address: string | null;
  email: string | null;
  website: string | null;
  // Supplied by the organisation's compliance documents once WS-5 lands; null until then.
  insuranceReference: string | null;
}

export interface BuyingListLine {
  description: string;
  qty: number;
  unit: string;
  section: string | null;
}

// The client sees only these fields. Every value is copied by name, so a new
// internal column on proposals or estimates never reaches a client's browser.
export interface PublicProposal {
  numberLabel: string;
  title: string;
  clientName: string;
  location: string | null;
  brief: string | null;
  currency: string;
  validUntil: string | null;
  jobProfile: string;
}

export interface PublicEstimateLine {
  id: string;
  groupLabel: string;
  description: string;
  descriptionHtml: string | null;
  qty: number;
  unit: string;
  unitRate: number;
  total: number;
}

export interface PublicScheduleLine {
  id: string;
  label: string;
  percent: number;
  description: string | null;
  descriptionHtml: string | null;
  kind: PaymentScheduleItem["kind"];
}

export interface PublicEstimate {
  revisionLabel: string;
  status: Estimate["status"];
  clientVisibleDetail: Estimate["clientVisibleDetail"];
  contingencyPct: number;
  taxLabel: string;
  taxPct: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  retentionPct: number | null;
  retentionMode: Estimate["retentionMode"];
  advancePct: number | null;
  whtPct: number | null;
  paymentTermsDays: number | null;
  defectsLiabilityDays: number | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  items: PublicEstimateLine[];
  schedule: PublicScheduleLine[];
}

export interface PublicPackSection {
  id: string;
  kind: PackSection["kind"];
  bodyHtml: string;
}

export interface PublicProposalView {
  proposal: PublicProposal;
  estimate: PublicEstimate;
  company: PublicCompany;
  sections: PublicPackSection[];
  buyingList: BuyingListLine[];
  viewCount: number;
}

/** The client's copy of an offer, built field by field from the internal records. */
export function toClientView(
  proposal: Proposal,
  jobProfile: string,
  estimate: Estimate,
  items: EstimateItem[],
  schedule: PaymentScheduleItem[],
  sections: PackSection[],
): Pick<PublicProposalView, "proposal" | "estimate" | "sections"> {
  const lines = estimate.clientVisibleDetail === "groups" ? groupItems(items) : items;
  return {
    proposal: {
      numberLabel: proposal.numberLabel,
      title: proposal.title,
      clientName: proposal.clientName,
      location: proposal.location,
      brief: proposal.brief,
      currency: proposal.currency,
      validUntil: proposal.validUntil,
      jobProfile,
    },
    estimate: {
      revisionLabel: estimate.revisionLabel,
      status: estimate.status,
      clientVisibleDetail: estimate.clientVisibleDetail,
      contingencyPct: estimate.contingencyPct,
      taxLabel: estimate.taxLabel,
      taxPct: estimate.taxPct,
      subtotal: estimate.subtotal,
      taxAmount: estimate.taxAmount,
      total: estimate.total,
      retentionPct: estimate.retentionPct,
      retentionMode: estimate.retentionMode,
      advancePct: estimate.advancePct,
      whtPct: estimate.whtPct,
      paymentTermsDays: estimate.paymentTermsDays,
      defectsLiabilityDays: estimate.defectsLiabilityDays,
      acceptedAt: estimate.acceptedAt,
      acceptedByName: estimate.acceptedByName,
      items: lines.map((i) => ({
        id: i.id, groupLabel: i.groupLabel, description: i.description, descriptionHtml: i.descriptionHtml,
        qty: i.qty, unit: i.unit, unitRate: i.unitRate, total: i.total,
      })),
      schedule: schedule.map((s) => ({
        id: s.id, label: s.label, percent: s.percent, description: s.description, descriptionHtml: s.descriptionHtml, kind: s.kind,
      })),
    },
    sections: sections.filter((s) => CLIENT_SECTIONS.includes(s.kind)).map((s) => ({ id: s.id, kind: s.kind, bodyHtml: s.bodyHtml })),
  };
}

const CLIENT_SECTIONS: PackSection["kind"][] = ["scope", "exclusions", "assumptions", "provisional_sums", "warranties", "terms"];

function groupItems(items: EstimateItem[]): EstimateItem[] {
  const byGroup = new Map<string, EstimateItem>();
  for (const item of items) {
    const existing = byGroup.get(item.groupLabel);
    if (existing) {
      existing.total += item.total;
    } else {
      byGroup.set(item.groupLabel, { ...item, description: item.groupLabel, qty: 1, unit: "sum", unitRate: item.total });
    }
  }
  return [...byGroup.values()].map((g) => ({ ...g, unitRate: g.total }));
}

export function publicViewService(db: Knex, repo: ProposalsRepository, terms: ProposalTermsRepository) {
  async function company(orgId: string): Promise<PublicCompany> {
    const org = await db("organization")
      .where({ id: orgId })
      .select("name", "logo", "phone", "address", "contact_email", "website")
      .first();
    return {
      name: (org?.name as string | undefined) ?? "Your contractor",
      logo: (org?.logo as string | null | undefined) ?? null,
      phone: (org?.phone as string | null | undefined) ?? null,
      address: (org?.address as string | null | undefined) ?? null,
      email: (org?.contact_email as string | null | undefined) ?? null,
      website: (org?.website as string | null | undefined) ?? null,
      insuranceReference: null,
    };
  }

  // Labour-only jobs hand the client a buying list: every verified measured
  // item across the proposal's take-offs, quantities only.
  async function buyingList(proposalId: string): Promise<BuyingListLine[]> {
    const rows = await db("precon_boq_rows as r")
      .join("precon_bills as b", "b.id", "r.bill_id")
      .join("precon_sessions as s", "s.id", "b.session_id")
      .where("s.proposal_id", proposalId)
      .whereIn("r.row_type", ["item", "provisional_sum"])
      .whereNot("r.status", "rejected")
      .whereNotNull("r.qty")
      .orderBy("b.sort", "asc")
      .orderBy("r.sort", "asc")
      .select("r.description", "r.qty", "r.unit", "r.element_group");
    return rows.map((r) => ({
      description: r.description as string,
      qty: Number(r.qty),
      unit: (r.unit as string | null) ?? "item",
      section: (r.element_group as string | null) ?? null,
    }));
  }

  return {
    /**
     * The client's view of a link's offer, plus the internal records the
     * public routes need for logging and responses. Only `view` may be sent.
     */
    async byToken(token: string): Promise<{ view: PublicProposalView; orgId: string; estimateId: string; proposal: Proposal; estimate: Estimate }> {
      const result = await repo.getByShareToken(token);
      if (!result) throw new NotFoundError("Proposal");
      const { proposal: proposalRow, estimate: estimateRow } = result;
      if (estimateRow.share_token_expires_at && new Date(estimateRow.share_token_expires_at) < new Date()) {
        throw new NotFoundError("Proposal");
      }
      const estimate = repo.toEstimate(estimateRow);
      const proposal = repo.toProposal(proposalRow);
      const jobProfile = proposalRow.job_profile ?? "full_contract";
      const [items, schedule, sections, identity, viewCount] = await Promise.all([
        repo.getItems(estimate.id),
        repo.getSchedule(estimate.id),
        terms.listPackSections(proposal.id),
        company(proposalRow.org_id),
        terms.countEvents(proposal.id, "client_viewed"),
      ]);
      const list = jobProfile === "labour_only" ? await buyingList(proposal.id) : [];
      return {
        orgId: proposalRow.org_id,
        estimateId: estimate.id,
        proposal,
        estimate,
        view: { ...toClientView(proposal, jobProfile, estimate, items, schedule, sections), company: identity, buyingList: list, viewCount },
      };
    },
  };
}
