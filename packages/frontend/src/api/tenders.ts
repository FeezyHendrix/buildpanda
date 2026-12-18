import api from "./client";
import type { PaginatedProposals, PlanDiscipline, Proposal, ProposalPlan, ProposalStatus } from "./proposals";

// A tender is a proposal seen from the estimator's side: the decision to
// pursue it, the basis it is priced on, the documents behind it and what
// still needs a person. The record is the proposal; these are its tender
// fields and calls.

export const BID_DECISIONS = ["pursue", "hold", "decline"] as const;
export type BidDecision = (typeof BID_DECISIONS)[number];

export const CONTRACT_BASES = ["lump_sum", "remeasurement", "cost_plus", "design_build", "other"] as const;
export type ContractBasis = (typeof CONTRACT_BASES)[number];

export const MEASUREMENT_UNITS = ["metric", "imperial"] as const;
export type MeasurementUnits = (typeof MEASUREMENT_UNITS)[number];

export interface TenderFields {
  country: string | null;
  units: MeasurementUnits;
  contractBasis: ContractBasis | null;
  /** When the price is due, as an instant; shown in `dueTimezone`. */
  dueAt: string | null;
  dueTimezone: string | null;
  /** The quantity surveyor responsible for this estimate. */
  ownerId: string | null;
  ownerName: string | null;
  clientContact: string | null;
  targetTrades: string[];
  constraints: string | null;
  bidDecision: BidDecision | null;
  bidDecisionReason: string | null;
  bidReviewOn: string | null;
  bidDecidedBy: string | null;
  bidDecidedByName: string | null;
  bidDecidedAt: string | null;
}

export type TenderListFields = Pick<TenderFields, "dueAt" | "dueTimezone" | "bidDecision" | "ownerId" | "ownerName">;

export const ESTIMATE_VIEWS = ["all", "undecided", "active", "sent", "won", "closed"] as const;
export type EstimateView = (typeof ESTIMATE_VIEWS)[number];
export type EstimateViewCounts = Record<EstimateView, number>;

export interface UpdateTenderInput {
  title?: string;
  clientName?: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  location?: string | null;
  brief?: string | null;
  currency?: string;
  status?: ProposalStatus;
  country?: string;
  units?: MeasurementUnits;
  contractBasis?: ContractBasis | null;
  dueAt?: string | null;
  dueTimezone?: string | null;
  ownerId?: string | null;
  clientContact?: string | null;
  targetTrades?: string[];
  constraints?: string | null;
}

export interface BidDecisionInput {
  decision: BidDecision;
  reason?: string;
  /** YYYY-MM-DD. Needed when the decision is hold. */
  reviewOn?: string;
}

/** Whether the documents this estimate is priced on have been confirmed by a person, and whether they changed since. */
export interface TenderBasis {
  state: "none" | "confirmed" | "changed";
  currentCount: number;
  confirmation: {
    id: string;
    confirmedAt: string;
    confirmedBy: string | null;
    confirmedByName: string | null;
    note: string | null;
    documentCount: number;
  } | null;
  changes: { added: number; removed: number };
}

export const ATTENTION_KEYS = [
  "bid_decision", "hold_review", "due", "basis_unconfirmed", "basis_changed", "stale_takeoffs", "unreviewed_quantities",
  "start_pricing", "unpriced_lines", "payment_schedule", "client_changes", "expiring", "convert",
] as const;
export type AttentionKey = (typeof ATTENTION_KEYS)[number];
export type AttentionSeverity = "blocker" | "warning" | "info";

/** One thing on this estimate that needs a person. The server sends facts; the page writes the words. */
export interface AttentionItem {
  key: AttentionKey;
  severity: AttentionSeverity;
  count: number | null;
  blocks: "pricing" | "issue" | null;
  data: Record<string, unknown>;
}

export const DOCUMENT_KINDS = ["drawing", "specification", "addendum", "boq", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export interface DocumentFields {
  kind: DocumentKind;
  issueName: string | null;
  issueDate: string | null;
  designStage: string | null;
  receivedOn: string | null;
  origin: string | null;
  contentSha256: string | null;
  uploadedByName: string | null;
  /** The newer document that replaced this one, when it is superseded. */
  supersededByPlanId: string | null;
}

export type RegisteredDocument = ProposalPlan & DocumentFields;

export interface DocumentDetailsInput {
  label?: string | null;
  sheetCode?: string | null;
  discipline?: PlanDiscipline | null;
  revision?: string | null;
  kind?: DocumentKind;
  issueName?: string | null;
  issueDate?: string | null;
  designStage?: string | null;
  receivedOn?: string | null;
  origin?: string | null;
}

export interface AddDocumentInput {
  fileId: string;
  label?: string;
  sheetCode?: string;
  discipline?: PlanDiscipline;
  revision?: string;
  kind?: DocumentKind;
  issueName?: string;
  issueDate?: string;
  designStage?: string;
  receivedOn?: string;
  origin?: string;
  /** A document id pairs this as its revision; null keeps both as separate documents. Left out, the server asks. */
  replaces?: string | null;
  allowDuplicate?: boolean;
}

/** The 409 the register answers with when the same bytes are already in it. */
export interface DuplicateDocumentDetails {
  reason: "duplicate_document";
  existingPlanId: string;
  existingLabel: string | null;
  existingSheetCode: string | null;
  existingRevision: string | null;
  existingFileName: string;
}

/** The 409 the register answers with when a sheet number is taken and a person must say what the new file is. */
export interface RevisionDecisionDetails {
  reason: "revision_decision_needed";
  candidatePlanId: string;
  candidateLabel: string | null;
  candidateSheetCode: string | null;
  candidateRevision: string | null;
  candidateFileName: string;
  candidateUploadedAt: string;
}

export type DocumentConflict = DuplicateDocumentDetails | RevisionDecisionDetails;

export interface EstimateListArgs {
  view?: EstimateView;
  q?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

export const tendersApi = {
  list: (args?: EstimateListArgs) =>
    api
      .get<PaginatedProposals>("/proposals", {
        params: { ...args, view: args?.view === "all" ? undefined : args?.view, q: args?.q || undefined },
      })
      .then((r) => r.data),

  update: (id: string, body: UpdateTenderInput) => api.patch<Proposal>(`/proposals/${id}`, body).then((r) => r.data),

  decide: (id: string, body: BidDecisionInput) => api.post<Proposal>(`/proposals/${id}/bid-decision`, body).then((r) => r.data),

  basis: (id: string) => api.get<TenderBasis>(`/proposals/${id}/basis`).then((r) => r.data),

  confirmBasis: (id: string, body: { note?: string }) =>
    api.post<TenderBasis>(`/proposals/${id}/basis/confirm`, body).then((r) => r.data),

  attention: (id: string) => api.get<{ items: AttentionItem[] }>(`/proposals/${id}/attention`).then((r) => r.data.items),

  documents: (id: string) => api.get<RegisteredDocument[]>(`/proposals/${id}/plans`).then((r) => r.data),

  addDocument: (id: string, body: AddDocumentInput) =>
    api.post<RegisteredDocument[]>(`/proposals/${id}/plans`, body).then((r) => r.data),

  updateDocument: (id: string, planId: string, body: DocumentDetailsInput) =>
    api.patch<RegisteredDocument[]>(`/proposals/${id}/plans/${planId}`, body).then((r) => r.data),
};
