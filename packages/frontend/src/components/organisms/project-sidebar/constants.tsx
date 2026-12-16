import type { ComponentType, SVGAttributes } from "react";
import type { FeatureFlagKey } from "@/lib/feature-flags";
import {
  AlertIcon,
  BinocularsIcon,
  BlocksIcon,
  CameraIcon,
  ClipboardIcon,
  GanttIcon,
  CalendarIcon,
  DocumentsIcon,
  FinancesIcon,
  InspectionsIcon,
  MaterialsIcon,
  TrendingUpIcon,
  UpdatesIcon,
} from "@/components/atoms/project-nav-icons";
import { icons2 } from "@/assets/icons2/icon2";

export type IconComponent = ComponentType<SVGAttributes<SVGSVGElement>>;

export interface NavEntry {
  label: string;
  slug: string;
  /** A component renders directly; a string is an icons2 asset src rendered via ReactSVG. */
  Icon: IconComponent | string;
  flag?: FeatureFlagKey;
  /** Permission resource from the backend `statement`; shown only with `<resource>:view`. */
  resource?: string;
  /**
   * The action the entry needs on that resource; `view` when omitted. Cost
   * pages ask for `viewCosts` — the contractor's internal position, which a
   * client-side role holds `finances:view` without.
   */
  action?: string;
}

export interface ProjectNavItem extends NavEntry {
  to: string;
  badge?: number;
  /** Active only on this exact path, for a link whose path starts the others. */
  end?: boolean;
}

export interface GroupNavItem extends ProjectNavItem {
  helper: string;
}

// The v2 sidebar structure with master's routes. Overview, Updates and Tasks
// stand alone at the top; the groups follow; Documents, Panda AI (under
// Intelligence), the team links and Settings are rendered by the sidebar itself.
export const NAV_ENTRIES: readonly NavEntry[] = [
  { label: "Overview", slug: "overview", Icon: icons2.overview },
  {
    label: "Updates",
    slug: "updates",
    resource: "updates",
    Icon: UpdatesIcon,
    flag: "project.updates",
  },
] as const;

export const TASKS_ENTRY: NavEntry = {
  label: "Tasks",
  slug: "tasks",
  resource: "tasks",
  Icon: TrendingUpIcon,
  flag: "projects.schedule",
};

export const MATERIALS_ENTRIES: readonly (NavEntry & { helper: string })[] = [
  {
    label: "Materials",
    slug: "materials",
    resource: "materials",
    Icon: MaterialsIcon,
    helper: "Orders & requests",
    flag: "commercial.materialsEquipment",
  },
  {
    label: "Material Approvals",
    slug: "material-approvals",
    resource: "materials",
    Icon: InspectionsIcon,
    helper: "Spec sign-off requests",
    flag: "commercial.materialsEquipment",
  },
  {
    label: "Material Log",
    slug: "material-log",
    resource: "materials",
    Icon: MaterialsIcon,
    helper: "Stock & audit trail",
    flag: "commercial.materialsLedger",
  },
  {
    label: "Equipment Requests",
    slug: "equipment-requests",
    resource: "materials",
    Icon: MaterialsIcon,
    helper: "Rental workflow",
    flag: "commercial.materialsEquipment",
  },
  {
    label: "Suppliers",
    slug: "suppliers",
    resource: "materials",
    Icon: MaterialsIcon,
    helper: "Supplier directory",
    flag: "commercial.materialsEquipment",
  },
] as const;

export const PROGRESS_ENTRIES: readonly (NavEntry & { helper: string })[] = [
  {
    label: "Build Stages",
    slug: "schedules/stages",
    resource: "stages",
    Icon: BlocksIcon,
    helper: "Phases & progress",
    flag: "projects.schedule",
  },
  {
    label: "Key Dates",
    slug: "schedules/key-dates",
    resource: "key-dates",
    Icon: CalendarIcon,
    helper: "Milestone dates",
    flag: "compliance.keyDates",
  },
  {
    label: "Site Activity",
    slug: "schedules/activities",
    resource: "schedule",
    Icon: TrendingUpIcon,
    helper: "Work items",
    flag: "projects.schedule",
  },
  {
    label: "Programme of work",
    slug: "schedules/project-chart",
    resource: "schedule",
    Icon: GanttIcon,
    helper: "Gantt chart",
    flag: "projects.schedule",
  },
] as const;

export const OPERATIONS_ENTRIES: readonly (NavEntry & { helper: string })[] = [
  {
    label: "Daily Log",
    slug: "schedules/daily-log",
    resource: "dailyLog",
    Icon: ClipboardIcon,
    helper: "Field reports",
    flag: "quality.dailyLogs",
  },
  {
    label: "Look Ahead",
    slug: "look-aheads",
    resource: "schedule",
    Icon: BinocularsIcon,
    helper: "Rolling look-ahead planning",
    flag: "projects.schedule",
  },
  {
    label: "Inspections",
    slug: "inspections",
    resource: "inspections",
    Icon: InspectionsIcon,
    helper: "Hold points & quality checks",
    flag: "quality.inspections",
  },
] as const;

export const SITE_CONTROL_ENTRIES: readonly (NavEntry & { helper: string })[] = [
  {
    label: "RFIs",
    slug: "rfis",
    resource: "rfis",
    Icon: AlertIcon,
    helper: "Requests for information",
    flag: "workflow.rfis",
  },
  {
    label: "Plans",
    slug: "plans",
    resource: "documents",
    Icon: DocumentsIcon,
    helper: "Drawings & revisions",
    flag: "projects.documents",
  },
  {
    label: "Media Library",
    slug: "media-library",
    resource: "documents",
    Icon: CameraIcon,
    helper: "Site photos & videos",
    flag: "projects.documents",
  },
  {
    label: "Approvals",
    slug: "approvals",
    resource: "approvals",
    Icon: InspectionsIcon,
    helper: "Client sign-offs",
    flag: "workflow.approvals",
  },
  {
    label: "Change Requests",
    slug: "change-requests",
    resource: "change-requests",
    Icon: FinancesIcon,
    helper: "Scope changes",
    flag: "workflow.changeRequests",
  },
  {
    label: "Selections",
    slug: "selections",
    resource: "selections",
    Icon: InspectionsIcon,
    helper: "Client choices & allowances",
    flag: "projects.selections",
  },
  {
    label: "Permits & Compliance",
    slug: "permits",
    resource: "permits",
    Icon: DocumentsIcon,
    helper: "Regulatory permits & expiry",
    flag: "compliance.permits",
  },
  {
    label: "Risk Register",
    slug: "risks",
    resource: "risks",
    Icon: AlertIcon,
    helper: "Exposures, owners & responses",
    flag: "quality.risks",
  },
] as const;

// Listed under a "Documents" heading, the way Panda AI sits under Intelligence.
export const DOCUMENT_ENTRIES: readonly NavEntry[] = [
  { label: "Documents", slug: "documents", resource: "documents", Icon: icons2.folderBlack, flag: "projects.documents" },
  { label: "BIMs", slug: "bim", resource: "bim", Icon: DocumentsIcon, flag: "projects.bim" },
] as const;

export const FINANCE_ENTRIES: readonly (NavEntry & { helper: string })[] = [
  {
    label: "Overview",
    slug: "finances",
    resource: "finances",
    Icon: FinancesIcon,
    helper: "Money position",
    flag: "commercial.finances",
  },
  {
    label: "Contracts & Phases",
    slug: "finances/contracts-phases",
    resource: "finances",
    Icon: BlocksIcon,
    helper: "Contracts, terms & phase costs",
    flag: "commercial.finances",
  },
  {
    label: "Expenses",
    slug: "finances/expenses",
    resource: "finances",
    action: "viewCosts",
    Icon: FinancesIcon,
    helper: "Site spend & purchase orders",
    flag: "commercial.finances",
  },
  {
    label: "Budget & Invoices",
    slug: "finances/budget-invoices",
    resource: "finances",
    Icon: DocumentsIcon,
    helper: "Billing sheet, invoices & payments",
    flag: "commercial.finances",
  },
  {
    label: "Change Orders",
    slug: "finances/change-orders",
    resource: "change-requests",
    Icon: ClipboardIcon,
    helper: "Variations, omissions & time claims",
    flag: "workflow.changeRequests",
  },
] as const;

export const CLIENT_ENTRIES: readonly NavEntry[] = [
  { label: "Overview", slug: "overview", Icon: icons2.grid },
  {
    label: "Updates",
    slug: "updates",
    resource: "updates",
    Icon: UpdatesIcon,
    flag: "project.updates",
  },
  {
    label: "Schedules",
    slug: "schedules",
    resource: "schedule",
    Icon: CalendarIcon,
    flag: "projects.schedule",
  },
  {
    label: "Selections",
    slug: "selections",
    resource: "selections",
    Icon: InspectionsIcon,
    flag: "projects.selections",
  },
  {
    label: "Finances",
    slug: "finances",
    resource: "finances",
    Icon: FinancesIcon,
    flag: "commercial.finances",
  },
  {
    label: "Documents",
    slug: "documents",
    resource: "documents",
    Icon: DocumentsIcon,
    flag: "projects.documents",
  },
] as const;
