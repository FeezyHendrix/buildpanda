// The drawings attached to a proposal, and the bill of quantities read off
// them, as types.
//
// Split from `types.ts` at the house 400-line ceiling. `types.ts` re-exports
// the lot, so no importer had to move.

import type { DocumentKind } from "./tender-types.ts";
import type { PlanDiscipline, PlanRevisionStatus } from "./types.ts";

export interface ProposalPlanRow {
  id: string;
  // null on a drawing uploaded into a take-off that has no proposal
  proposal_id: string | null;
  takeoff_id: string | null;
  file_id: string;
  label: string | null;
  sheet_code: string | null;
  discipline: PlanDiscipline | null;
  revision: string | null;
  revision_status: PlanRevisionStatus;
  supersedes_plan_id: string | null;
  uploaded_by: string | null;
  uploaded_at: string;
  sort: number;
  // What the document is and where it came from, as the issuer described it.
  kind: DocumentKind;
  issue_name: string | null;
  issue_date: string | null;
  design_stage: string | null;
  received_on: string | null;
  origin: string | null;
}

export interface ProposalPlan {
  id: string;
  proposalId: string | null;
  takeoffId: string | null;
  fileId: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  label: string | null;
  sheetCode: string | null;
  discipline: PlanDiscipline | null;
  revision: string | null;
  revisionStatus: PlanRevisionStatus;
  supersedesPlanId: string | null;
  /** The plan that replaced this one, when it has been superseded. */
  supersededByPlanId: string | null;
  uploadedBy: string | null;
  uploadedByName: string | null;
  uploadedAt: string;
  sort: number;
  kind: DocumentKind;
  issueName: string | null;
  issueDate: string | null;
  designStage: string | null;
  receivedOn: string | null;
  origin: string | null;
  /** sha256 of the file's bytes; null for files stored before uploads were hashed. */
  contentSha256: string | null;
}

/** The descriptive fields a person fills in on a registered document. */
export interface PlanMetadata {
  kind?: DocumentKind;
  issueName?: string | null;
  issueDate?: string | null;
  designStage?: string | null;
  receivedOn?: string | null;
  origin?: string | null;
}

export interface CreateProposalPlanInput extends PlanMetadata {
  fileId: string;
  label?: string;
  sheetCode?: string;
  discipline?: PlanDiscipline;
  revision?: string;
  /**
   * The decision that comes with a revised sheet: the plan id it replaces, or
   * null to keep both as separate documents. Absent means no decision yet.
   */
  replaces?: string | null;
  /** Register the file even though the same bytes are already in the register. */
  allowDuplicate?: boolean;
}

export interface UpdateProposalPlanInput extends PlanMetadata {
  label?: string | null;
  sheetCode?: string | null;
  discipline?: PlanDiscipline | null;
  revision?: string | null;
}

export interface ProposalBoqItemRow {
  id: string;
  proposal_id: string;
  group_label: string;
  description: string;
  description_html: string | null;
  qty: number | string;
  unit: string;
  sort: number;
}

export interface ProposalBoqItem {
  id: string;
  proposalId: string;
  groupLabel: string;
  description: string;
  descriptionHtml: string | null;
  qty: number;
  unit: string;
  sort: number;
}

export interface CreateBoqItemInput {
  groupLabel: string;
  description: string;
  descriptionHtml?: string | null;
  qty: number;
  unit: string;
  sort?: number;
}

// ---------- proposal → project handoff ----------
