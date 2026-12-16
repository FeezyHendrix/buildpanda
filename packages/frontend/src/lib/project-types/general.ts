import type { CurrencyCode } from "../currency";
export type RiskLevel = "Low" | "Medium" | "High";
export type ProjectStatus = "On Track" | "At Risk" | "Delayed";
export type PhaseStatus = "Done" | "InProgress" | "Pending";
export type Currency = CurrencyCode;
export type Tone =
  | "brand"
  | "orange"
  | "green"
  | "purple"
  | "amber"
  | "red"
  | "gray";

export type UpdateCategory =
  | "Progress"
  | "Material Delivery"
  | "Inspections"
  | "Issues";
export type UpdateStatus =
  | "Open"
  | "Approved"
  | "Inspected"
  | "Resolved"
  | "Escalated";

// What Panda AI drafts for a project. The audience differs per value: `weekly`
// is the homeowner-facing client update, `daily` is the internal end-of-day
// digest written for the build team and never addressed to the client.
export const AI_UPDATE_CADENCES = ["off", "daily", "weekly", "both"] as const;
export type AiUpdateCadence = (typeof AI_UPDATE_CADENCES)[number];

// The non-null values of `ProjectUpdate.generatedKind`.
export const AI_DRAFT_KINDS = ["weekly", "daily"] as const;
export type AiDraftKind = (typeof AI_DRAFT_KINDS)[number];

export type MediaType = "photo" | "video";
export type DocumentStatus = "Verified" | "Pending" | "Expired";
export type InspectionStatus = "Action Required" | "Completed" | "Scheduled";
export type MilestoneStatus = "Completed" | "InProgress" | "Pending";
export type MilestoneClaimState = "pending" | "claimable" | "claimed" | "certified" | "paid";
export type SignOffStatus = "Verified" | "Scheduled" | "Pending";
export type LedgerType = "Release" | "Deposit" | "Hold";
export type DisputeStatus = "Open" | "Resolved" | "Withdrawn";
export type ActivityStatus =
  | "Planned"
  | "InProgress"
  | "Completed"
  | "Cancelled";
export type WeatherCondition =
  | "Sunny"
  | "Cloudy"
  | "Rain"
  | "Storm"
  | "Fog"
  | "ExtremeHeat";
// BuildPanda's seeded service catalogue. It is no longer the list the UI
// renders — that comes from `GET /projects/:id/inspection-categories`, which
// adds each workspace's own categories on top. Kept only as the seed names.
export const INSPECTION_CATEGORIES = [
  "Structural",
  "Quantity Survey",
  "General Progress",
  "Electrical",
  "Plumbing",
] as const;
export type InspectionCategory = "All Reports" | (typeof INSPECTION_CATEGORIES)[number];

export const INSPECTION_OUTCOMES = ["pass", "fail"] as const;
export type InspectionOutcome = (typeof INSPECTION_OUTCOMES)[number];

/**
 * Where the service order has got to. An inspection is a job BuildPanda is
 * asked to do, not a note the builder writes about its own work: the client
 * requests it, BuildPanda schedules it by assigning an inspector, the
 * inspector attends, and the report is issued.
 */
export const SERVICE_STATUSES = [
  "Requested",
  "Scheduled",
  "Attended",
  "Reported",
  "Cancelled",
] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

/** Which side of the contract asked for the inspection. Recorded, not claimed. */
export type RequesterSide = "client" | "contractor";
export type NotificationType =
  | "update_posted"
  | "update_action_required"
  | "inspection_scheduled"
  | "milestone_released"
  | "milestone_disputed"
  | "document_uploaded";

export interface ProjectPhase {
  id: string;
  name: string;
  status: PhaseStatus;
  /** Display text; use startDate / endDate for anything that computes. */
  dateRange: string;
  startDate: string | null;
  endDate: string | null;
}

export type RfiStatus = "Draft" | "Open" | "InReview" | "Answered" | "Closed" | "Void";
export type RfiPriority = "Low" | "Normal" | "High";

export interface Rfi {
  id: string;
  projectId: string;
  number: number;
  subject: string;
  question: string;
  questionHtml: string | null;
  status: RfiStatus;
  priority: RfiPriority;
  visibility: "internal" | "shared";
  ballInCourtId: string | null;
  ballInCourtName: string | null;
  ballInCourtEmail: string | null;
  assigneeRole: string | null;
  dueDate: string | null;
  officialResponse: string | null;
  officialResponseHtml: string | null;
  officialRespondedById: string | null;
  officialRespondedByName: string | null;
  officialRespondedAt: string | null;
  costImpact: boolean;
  scheduleImpact: boolean;
  changeRequestId: string | null;
  reopenedCount: number;
  createdById: string | null;
  createdByName: string | null;
  /** Past its due date and still unanswered, judged on the project's local day. */
  isOverdue: boolean;
  overdueDays: number;
  commentCount: number;
  responseCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RfiComment {
  id: string;
  rfiId: string;
  authorId: string;
  authorName: string;
  body: string;
  contentHtml: string | null;
  attachments: { fileId: string; url: string; name: string }[];
  references: { type: "action_item" | "activity"; id: string; label: string }[];
  isProposedResponse: boolean;
  createdAt: string;
}

export interface RfiEvent {
  id: string;
  rfiId: string;
  type: string;
  actorId: string | null;
  actorLabel: string | null;
  detail: unknown;
  createdAt: string;
}

export interface RfiDetail extends Rfi {
  comments: RfiComment[];
  events: RfiEvent[];
}

export type BimVersionStatus = "Processing" | "Ready" | "Failed";

export interface BimModel {
  id: string;
  projectId: string;
  name: string;
  discipline: string | null;
  currentVersionId: string | null;
  status: BimVersionStatus | null;
  elementCount: number | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BimIssueStatus = "Open" | "Closed";

export interface BimCoordinationIssue {
  id: string;
  bimModelId: string;
  elementGuid: string | null;
  position: unknown;
  title: string;
  description: string | null;
  status: BimIssueStatus;
  rfiId: string | null;
  assigneeId: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BimUploadTicket =
  | { mode: "single"; storagePath: string; url: string }
  | {
      mode: "multipart";
      storagePath: string;
      uploadId: string;
      partSize: number;
      parts: { partNumber: number; url: string }[];
    };
