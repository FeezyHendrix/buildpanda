// The tender side of a proposal, as types: its basis (when it is due, under
// what contract, who is responsible), the decision to pursue it, the document
// basis the QS confirmed, and what needs attention before it can be issued.
//
// Split from `types.ts` at the house 400-line ceiling. `types.ts` re-exports
// the lot, so importers use one path.

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const CONTRACT_BASES = ["lump_sum", "remeasurement", "cost_plus", "design_build", "other"] as const;
export type ContractBasis = (typeof CONTRACT_BASES)[number];

export const BID_DECISIONS = ["pursue", "hold", "decline"] as const;
export type BidDecision = (typeof BID_DECISIONS)[number];

// The lists a QS works from: what still needs a decision, what is being
// priced, what is with the client, what was won, and what is closed.
export const PROPOSAL_VIEWS = ["undecided", "active", "sent", "won", "closed"] as const;
export type ProposalView = (typeof PROPOSAL_VIEWS)[number];

export const DOCUMENT_KINDS = ["drawing", "specification", "addendum", "boq", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** The tender columns on a proposal row, plus the two names a read joins in. */
export interface TenderColumns {
  country: string | null;
  units: UnitSystem;
  contract_basis: ContractBasis | null;
  due_at: Date | string | null;
  due_timezone: string | null;
  owner_id: string | null;
  client_contact: string | null;
  target_trades: string[] | null;
  constraints: string | null;
  bid_decision: BidDecision | null;
  bid_decision_reason: string | null;
  bid_review_on: string | null;
  bid_decided_by: string | null;
  bid_decided_at: Date | string | null;
  owner_name?: string | null;
  bid_decided_by_name?: string | null;
}

export interface TenderFields {
  country: string | null;
  units: UnitSystem;
  contractBasis: ContractBasis | null;
  dueAt: string | null;
  dueTimezone: string | null;
  /** The QS responsible for the tender. */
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

export interface TenderPatch {
  country?: string;
  units?: UnitSystem;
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
  reviewOn?: string;
}

export interface ProposalViewCounts {
  all: number;
  undecided: number;
  active: number;
  sent: number;
  won: number;
  closed: number;
}

export interface ProposalListParams {
  status?: string;
  view?: ProposalView;
  q?: string;
  limit: number;
  offset: number;
}

// ---------- document basis ----------

export interface BasisManifestEntry {
  planId: string;
  fileId: string;
  sha256: string | null;
  kind: DocumentKind;
  sheetCode: string | null;
  revision: string | null;
  label: string | null;
}

export interface BasisConfirmationRow {
  id: string;
  proposal_id: string;
  confirmed_by: string | null;
  confirmed_at: Date | string;
  note: string | null;
  manifest: BasisManifestEntry[];
  manifest_hash: string;
  document_count: number;
  confirmed_by_name?: string | null;
}

export interface BasisConfirmation {
  id: string;
  confirmedAt: string;
  confirmedBy: string | null;
  confirmedByName: string | null;
  note: string | null;
  documentCount: number;
}

/** Whether the documents the tender is priced on are the ones the QS confirmed. */
export interface Basis {
  state: "none" | "confirmed" | "changed";
  currentCount: number;
  confirmation: BasisConfirmation | null;
  changes: { added: number; removed: number };
}

// ---------- attention queue ----------

export const ATTENTION_KEYS = [
  "bid_decision",
  "hold_review",
  "due",
  "basis_unconfirmed",
  "basis_changed",
  "stale_takeoffs",
  "unreviewed_quantities",
  "start_pricing",
  "unpriced_lines",
  "payment_schedule",
  "client_changes",
  "expiring",
  "convert",
] as const;
export type AttentionKey = (typeof ATTENTION_KEYS)[number];

export type AttentionSeverity = "blocker" | "warning" | "info";

/** One fact that needs a person. The client writes the words; the server only states the fact. */
export interface AttentionItem {
  key: AttentionKey;
  severity: AttentionSeverity;
  count: number | null;
  blocks: "pricing" | "issue" | null;
  data: Record<string, unknown>;
}

// ---------- document intake ----------

/** `details` of the 409 raised when the same bytes are already registered. */
export interface DuplicateDocumentDetails {
  reason: "duplicate_document";
  existingPlanId: string;
  existingLabel: string | null;
  existingSheetCode: string | null;
  existingRevision: string | null;
  existingFileName: string;
}

/** `details` of the 409 raised when a sheet number is already current and no decision came with the upload. */
export interface RevisionDecisionDetails {
  reason: "revision_decision_needed";
  candidatePlanId: string;
  candidateLabel: string | null;
  candidateSheetCode: string | null;
  candidateRevision: string | null;
  candidateFileName: string;
  candidateUploadedAt: string;
}
