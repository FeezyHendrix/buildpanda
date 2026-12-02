import type { Rfi } from "./general";
export type ApprovalStatus = "Pending" | "Approved" | "Rejected" | "Resubmit";

/** A file submitted with an approval request. The list returns the first few; `Approval.attachmentCount` is the total. */
export interface ApprovalAttachment {
  id: string;
  fileName: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  /** Short-lived view link; absent when the viewer may not open the file. */
  url?: string | null;
}

export interface Approval {
  id: string;
  projectId: string;
  title: string;
  category: string | null;
  description: string | null;
  status: ApprovalStatus;
  response: string | null;
  responseHtml: string | null;
  dueDate: string | null;
  submittedById: string | null;
  requestedReviewerId: string | null;
  requestedReviewerName: string | null;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  commentCount: number;
  /** The list carries the first three; the detail carries them all. */
  attachments: ApprovalAttachment[];
  attachmentCount: number;
  /** The caller may record a decision: the same rule the PATCH guard enforces. */
  viewerCanDecide: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface RfiCounts {
  all: number;
  open: number;
  answered: number;
  closed: number;
  overdue: number;
}

export interface RfiPage {
  items: Rfi[];
  total: number;
  page: number;
  pageSize: number;
  counts: RfiCounts;
}

export interface ApprovalCounts {
  needsMe: number;
  awaiting: number;
  approved: number;
  rejected: number;
  changesRequested: number;
}

export interface ApprovalPage {
  items: Approval[];
  total: number;
  page: number;
  pageSize: number;
  counts: ApprovalCounts;
}

export interface Approver {
  id: string;
  name: string;
  role: string;
}

export interface ApprovalCategory {
  id: string;
  name: string;
}

export interface ApprovalComment {
  id: string;
  approvalId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ApprovalDecision {
  id: string;
  decision: ApprovalStatus;
  note: string | null;
  noteHtml: string | null;
  actorId: string | null;
  actorName: string | null;
  decidedAt: string;
  revision: number;
}

export interface ApprovalRevision {
  revision: number;
  submittedAt: string;
  attachments: ApprovalAttachment[];
  decision: ApprovalStatus | null;
  decisionNote: string | null;
}

export interface ApprovalDetail extends Approval {
  comments: ApprovalComment[];
  decisions: ApprovalDecision[];
  revisions: ApprovalRevision[];
}

export type SelectionStatus = "open" | "decided" | "cancelled";

export interface SelectionOption {
  id: string;
  selectionId: string;
  name: string;
  description: string | null;
  price: number | null;
  sortOrder: number;
}

export interface Selection {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  category: string | null;
  allowanceAmount: number | null;
  currency: string;
  dueDate: string | null;
  status: SelectionStatus;
  chosenOptionId: string | null;
  decidedById: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  changeRequestId: string | null;
  createdById: string | null;
  /** Chosen option price minus allowance when both are present (min 0). */
  overage: number | null;
  options: SelectionOption[];
  createdAt: string;
  updatedAt: string;
}
