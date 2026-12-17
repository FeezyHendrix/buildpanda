import type { PhaseStatus, ProjectStatus, RiskLevel, Currency, ProjectPhase, Tone, MediaType, UpdateStatus, UpdateCategory, DocumentStatus, InspectionStatus, ServiceStatus, InspectionOutcome, RequesterSide } from "./general";
export type StageStatus = PhaseStatus;

export type KnownParticipantRole =
  | "client"
  | "project_manager"
  | "architect"
  | "inspector"
  | "guest"
  | "materials_requester"
  | "materials_approver";
export type ParticipantRole = KnownParticipantRole | (string & {});
export type ParticipantStatus = "invited" | "active" | "revoked";

/**
 * Which side of the contract a person sits on. It decides who can be
 * ball-in-court on an RFI, who approves a valuation and who signs an
 * inspection — a "Client" role label alone never said (finding #14).
 */
export const PARTICIPANT_SIDES = ["client", "contractor", "consultant"] as const;
export type ParticipantSide = (typeof PARTICIPANT_SIDES)[number];
export type SectionPermission = "hidden" | "view" | "edit";
export type ParticipantPermissions = Record<string, SectionPermission>;

export interface ProjectParticipant {
  id: string;
  projectId: string;
  userId: string | null;
  name: string | null;
  email: string;
  role: ParticipantRole | "owner";
  side: ParticipantSide | null;
  status: ParticipantStatus;
  permissions: ParticipantPermissions;
  grants: Record<string, string[]> | null;
  /** The personal link of a pending invite; present only for people who may manage the team. */
  inviteUrl?: string | null;
  /** "workspace" for someone in the company: their access comes from their company role. */
  source?: "workspace";
  /** A company member added to this project, as opposed to an owner or admin who sees every project. */
  addedToProject?: boolean;
  createdAt: string;
}

export interface ProjectAccess {
  userId?: string;
  projectId?: string;
  organizationId?: string | null;
  relationship: "company" | ParticipantRole | "none";
  orgRole: string | null;
  /** Effective resource permissions (org role ∪ participant overlay), e.g. { finances: ["view"] }. */
  permissions: Record<string, string[]>;
  /**
   * Per-participant page-access matrix (dotted section key -> hidden|view|edit),
   * or null when the participant has no explicit matrix (falls back to role
   * defaults). When present it is the source of truth for per-page visibility.
   */
  sections: Record<string, "hidden" | "view" | "edit"> | null;
  capabilities: {
    canViewReporting?: boolean;
    canSeeAllExpenses?: boolean;
    canManage: boolean;
    canViewAll: boolean;
    canManageParticipants: boolean;
    canDecideApprovals: boolean;
    canDecideSelections: boolean;
    /**
     * The cost position is the contractor's own — expenses, purchase orders,
     * budget vs actual, cost variance. A client-side participant sees the
     * contract they are party to and never the costs behind it.
     */
    canViewCosts: boolean;
    canComment: boolean;
  };
}

/**
 * Whether a nav entry / page is visible. The effective RBAC map
 * (`access.permissions`) is the single source of truth: the backend already
 * folds org role, participant role defaults and the per-participant section
 * matrix (including `hidden` revocation) into it, so visibility here matches
 * exactly what the API authorizes. Entries without a resource are unrestricted.
 * Presentation only — backend enforces regardless.
 */
export function canViewSection(
  access: ProjectAccess | undefined,
  _sectionKey: string | undefined,
  resource?: string,
  /** The action the section needs; `view` when omitted (cost pages pass `viewCosts`). */
  action?: string,
): boolean {
  if (!resource) return true;
  if (!access) return false;
  if (!action || action === "view") return canViewResource(access, resource);
  return canResourceAction(access, resource, action);
}

/**
 * Whether the caller may view a permissioned resource. Entries without a
 * resource are unrestricted; missing access denies protected content.
 */
export function canViewResource(
  access: ProjectAccess | undefined,
  resource?: string,
): boolean {
  if (!resource) return true;
  if (!access) return false;
  return (access.permissions?.[resource] ?? []).includes("view");
}

/**
 * Whether the caller may perform an action on a resource. each action needs its exact effective permission.
 * Presentation only — the backend enforces regardless.
 */
export function canResourceAction(
  access: ProjectAccess | undefined,
  resource: string,
  action: string,
): boolean {
  if (!access) return false;
  const actions = access.permissions?.[resource] ?? [];
  return actions.includes(action);
}

export interface MyProjectCard {
  id: string;
  name: string;
  address: string | null;
  status: string;
  health_score: number | null;
  risk: string | null;
  progress_percent: number | null;
  budget_total: number | null;
  budget_used: number | null;
  currency: string;
  folder_tone: string | null;
  updated_at: string;
}

export interface Stage {
  buildingPhaseId?: string | null; baselineStartDate?: string | null; baselineEndDate?: string | null;
  id: string;
  projectId: string;
  name: string;
  status: StageStatus;
  startDate: string | null;
  endDate: string | null;
  dateRange: string | null;
  progressPercent: number;
  value: number;
  sortOrder: number;
  /** Contract (main or change order) that prices this phase; null until assigned. */
  contractId?: string | null;
  /** Estimated figures a PM types on the Phases tab; costs are read from expenses and POs. */
  expectedCost?: number | null;
  estimatedLaborHours?: number | null;
  laborBudget?: number | null;
  materialBudget?: number | null;
  usedLaborHours?: number | null;
  usedMaterialCost?: number | null;
  totalCost?: number | null;
}

export interface Project {
  startDate?: string | null; endDate?: string | null;
  id: string;
  ownerId: string | null;
  name: string;
  address: string;
  status: ProjectStatus;
  healthScore: number;
  risk: RiskLevel;
  progressPercent: number;
  budgetTotal: number;
  budgetUsed: number;
  budgetMin: number | null;
  budgetMax: number | null;
  currency: Currency;
  pendingApprovals: number;
  nextInspection: { type: string; date: string };
  folderTone: "orange" | "brand" | "green" | "purple";
  updatedAt: string;
  createdAt: string;
  timeline: ProjectPhase[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
  avatarUrl?: string;
  initialsTone?: Tone;
}

export interface MediaItem {
  id: string;
  type: MediaType;
  url: string;
}

export interface UpdateAction {
  status: UpdateStatus;
  takenAt: string | null;
  takenBy: { id: string; name: string } | null;
}

export interface ProjectUpdate {
  id: string;
  projectId: string;
  activityId: string | null;
  author: Person;
  category: UpdateCategory;
  title: string;
  description: string;
  media: MediaItem[];
  cta: { label: string; tone: "primary" | "secondary" };
  secondaryAction?: { label: string };
  status: UpdateStatus;
  action: UpdateAction;
  isDraft: boolean;
  generatedKind: string | null;
  createdAt: string;
}

export interface UpdateComment {
  id: string;
  updateId: string;
  author: { id: string; name: string };
  body: string;
  createdAt: string;
}

export type CategoryGroup = "document" | "plan" | "media";

export interface DocumentCategory {
  id: string;
  name: string;
  fileCount: number;
  totalSize: string;
  tone: Tone;
  group: CategoryGroup;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  fileName: string;
  size: string;
  category: string;
  categoryId: string | null;
  group: CategoryGroup;
  uploadedAt: string;
  status: DocumentStatus;
  versionNo: number;
  versionCount: number;
  currentVersionId: string | null;
  title: string | null;
  revision: string | null;
  supersedesId: string | null;
  visibility: DocumentVisibility;
  documentDate: string | null;
}

/** Internal to the delivery team, or issued to the client. */
export const DOCUMENT_VISIBILITIES = ["internal", "shared"] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNo: number;
  revisionLabel: string | null;
  fileName: string;
  size: string;
  notes: string | null;
  uploadedById: string | null;
  isCurrent: boolean;
  createdAt: string;
}

export interface InspectionReport {
  id: string;
  projectId: string;
  inspector: Person;
  /** The BuildPanda inspector's user id — null until BuildPanda assigns one. */
  inspectorUserId: string | null;
  title: string;
  /** A name from the project's category list, not a fixed union. */
  category: string;
  description: string;
  status: InspectionStatus;
  serviceStatus: ServiceStatus;
  riskLevel: RiskLevel;
  scheduledAt: string;
  activityId: string | null;
  location: string | null;
  holdPoint: boolean;
  outcome: InspectionOutcome | null;
  findings: string | null;
  reinspectionDate: string | null;
  inspectedAt: string | null;
  inspectedByName: string | null;
  requestedById: string | null;
  requestedBySide: RequesterSide;
  /** The party being inspected. The contractor is the subject, never the author. */
  contractorName: string | null;
  reportIssuedAt: string | null;
  /** Recorded, never charged — money is logged, not transacted. */
  feeAmount: number | null;
  feeCurrency: string | null;
  media: MediaItem[];
  reportUrl?: string;
}
