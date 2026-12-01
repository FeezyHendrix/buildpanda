import type { Currency } from "../projects/types.ts";
import type { AiSuggestion } from "../panda-ai/types.ts";

export interface BudgetReportingSlice {
  totalPlanned: number;
  totalCommitted: number;
  totalActual: number;
  totalVariance: number;
  totalRemaining: number;
  categoryCount: number;
  overBudgetCount: number;
  categories: BudgetCategoryPoint[];
}

export interface BudgetCategoryPoint {
  id: string;
  name: string;
  costCode: string | null;
  planned: number;
  committed: number;
  actual: number;
  variance: number;
}

export type PeriodYYYYMM = string;

export interface CashFlowPoint {
  period: PeriodYYYYMM;
  planned: number;
  actual: number;
  cumulativePlanned: number;
  cumulativeActual: number;
}

export interface CashFlowSlice {
  points: CashFlowPoint[];
}

export interface InvoiceAgingBuckets {
  current: number;
  thirtyToSixty: number;
  sixtyToNinety: number;
  overNinety: number;
}

export interface InvoiceReportingSlice {
  count: number;
  invoicedTotal: number;
  paidTotal: number;
  outstanding: number;
  retentionHeld: number;
  overdueCount: number;
  aging: InvoiceAgingBuckets;
}

export interface MilestoneSlice {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  lockedInEscrow: number;
}

export interface ChangeRequestSlice {
  approvedCostImpact: number;
  pendingCostImpact: number;
}

export interface FinanceReportingSlice {
  budget: BudgetReportingSlice;
  cashFlow: CashFlowSlice;
  invoices: InvoiceReportingSlice;
  milestones: MilestoneSlice;
  changeRequests: ChangeRequestSlice;
}

export interface PhaseRef {
  id: string;
  name: string;
  progressPercent: number;
}

/** Activities carrying an unresolved delay, and the time booked against them. */
export interface DelayedActivitiesSlice {
  count: number;
  daysLost: number;
}

export interface ScheduleReportingSlice {
  progressPercent: number;
  phasesInProgress: PhaseRef[];
  phasesUpcoming: PhaseRef[];
  programmeCostCurve: CashFlowPoint[] | null;
  /** The completion date in the contract. */
  completionDate: string | null;
  /** Where completion stands once awarded extensions of time are applied. */
  revisedCompletionDate: string | null;
  eotDaysApproved: number;
  eotDaysPending: number;
  /**
   * Liquidated-damages exposure: days late beyond the revised completion date
   * times the contract LD rate, capped. Null until the contract carries LD terms.
   */
  ldExposure: number | null;
  delayedActivities: DelayedActivitiesSlice;
  /**
   * How far the projected finish has moved from the baseline programme, in
   * calendar days; positive = behind. Zero until a baseline exists.
   */
  timelineShiftDays: number;
  timelineShiftStatus: "on_schedule" | "behind" | "ahead";
  /** Work rows only: summaries and milestones are not work items. */
  workItems: { total: number; completed: number; remaining: number };
  /** Non-voided daily logs dated today, in the project's timezone. */
  dailyLogsToday: number;
}

export interface OperationsReportingSlice {
  pendingApprovals: number;
  expiringPermits: number;
  overdueActivities: number;
  upcomingKeyDates: number;
  missedKeyDates: number;
  /** Orders past their needed-by (or promised late) and not yet delivered. */
  lateMaterialOrders: number;
  pendingMaterialApprovals: number;
  /** RFIs past their reply date and still unanswered. */
  overdueRfis: number;
  overdueTasks: number;
  /** An expired permit is a stop-work risk; an expiring one is a diary note. */
  expiredPermits: number;
  expiringSoonPermits: number;
}

export interface HealthPoint {
  at: string;
  score: number;
}

export interface HealthReportingSlice {
  score: number | null;
  suggestions: AiSuggestion[];
  lastAnalyzedAt: string | null;
  trendOldestFirst: HealthPoint[];
}

export interface RiskReportingSlice {
  open: number;
  high: number;
}

export interface InspectionReportingSlice {
  total: number;
  failed: number;
  pending: number;
}

export interface ActivityReportingSlice {
  recentUpdateCount: number;
  daysSinceLastUpdate: number | null;
  recentDailyLogCount: number;
  phaseCount: number;
  pendingPhaseCount: number;
}

export interface ProjectReportingSnapshot {
  projectId: string;
  generatedAt: string;
  currency: Currency;
  projectName: string;
  status: string;
  finance: FinanceReportingSlice;
  schedule: ScheduleReportingSlice;
  operations: OperationsReportingSlice;
  health: HealthReportingSlice;
  risks: RiskReportingSlice;
  inspections: InspectionReportingSlice;
  activity: ActivityReportingSlice;
}

export interface ProjectInfoRow {
  name: string;
  status: string;
  currency: Currency;
  progress_percent: number;
}

export interface PhaseRow {
  id: string;
  name: string;
  status: string;
  progress_percent: number;
  sort_order: number;
}

export interface ReportingReadOptions { can?: (resource: string, action: string) => boolean; expenseReaderId?: string; taskReaderId?: string }
