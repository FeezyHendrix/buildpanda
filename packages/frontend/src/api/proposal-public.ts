import type { Estimate, EstimateItem, PackSection, PaymentScheduleItem, Proposal } from "./proposals";

// What a client receives through a proposal link, and how they answer it.

export interface PublicCompany {
  name: string;
  logo: string | null;
  phone: string | null;
  address: string | null;
  email: string | null;
  website: string | null;
  insuranceReference: string | null;
}

export interface BuyingListLine {
  description: string;
  qty: number;
  unit: string;
  section: string | null;
}

export type ClientResponse = "accept" | "decline" | "change_requested";

/** The client's copy of an offer: the server sends these fields and no others. */
export type PublicProposal = Pick<Proposal, "numberLabel" | "title" | "clientName" | "location" | "brief" | "currency" | "validUntil"> & { jobProfile: string };
export type PublicEstimateLine = Pick<EstimateItem, "id" | "groupLabel" | "description" | "qty" | "unit" | "unitRate" | "total"> & { descriptionHtml: string | null };
export type PublicScheduleLine = Pick<PaymentScheduleItem, "id" | "label" | "percent" | "description" | "kind"> & { descriptionHtml: string | null };
export type PublicEstimate = Pick<
  Estimate,
  | "revisionLabel" | "status" | "clientVisibleDetail" | "contingencyPct" | "taxLabel" | "taxPct" | "subtotal" | "taxAmount" | "total"
  | "retentionPct" | "retentionMode" | "advancePct" | "whtPct" | "paymentTermsDays" | "defectsLiabilityDays" | "acceptedAt" | "acceptedByName"
> & { items: PublicEstimateLine[]; schedule: PublicScheduleLine[] };

export type PublicPackSection = Pick<PackSection, "id" | "kind" | "bodyHtml">;

export interface PublicProposalView {
  proposal: PublicProposal;
  estimate: PublicEstimate;
  company: PublicCompany;
  sections: PublicPackSection[];
  buyingList: BuyingListLine[];
  viewCount: number;
}
