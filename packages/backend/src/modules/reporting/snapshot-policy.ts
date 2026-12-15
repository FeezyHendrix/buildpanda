const reads = {
  project: [["project", "view"]], categories: [["finances", "viewCosts"]], periods: [["finances", "viewCosts"]], budgetDeltas: [["finances", "viewCosts"]], programmePhasing: [["finances", "viewCosts"]],
  invoiceList: [["finances", "view"]], milestoneAgg: [["finances", "view"]], escrowRow: [["finances", "view"]], changeApproved: [["change-requests", "view"]], changePending: [["change-requests", "view"]],
  phases: [["stages", "view"]], stageRows: [["stages", "view"], ["finances", "viewCosts"]], sovLines: [["stages", "view"]], stageCostRows: [["stages", "view"], ["finances", "viewCosts"]], monthlyActual: [["finances", "viewCosts"]],
  pendingApprovals: [["approvals", "view"]], expiringPermits: [["permits", "view"]], expiredPermits: [["permits", "view"]], expiringSoonPermits: [["permits", "view"]],
  overdueActivities: [["schedule", "view"]], upcomingKeyDates: [["key-dates", "view"]], missedKeyDates: [["key-dates", "view"]], projectDates: [["schedule", "view"]], eotPosition: [["change-requests", "view"]], delayedActivities: [["schedule", "view"]], timelineShift: [["schedule", "view"]],
  riskOpen: [["risks", "view"]], riskHigh: [["risks", "view"]], trendRows: [["project", "view"]], inspections: [["inspections", "view"]], recentUpdates: [["updates", "view"]], latestUpdate: [["updates", "view"]], recentDailyLogs: [["dailyLog", "view"]],
  lateMaterialOrders: [["materials", "view"]], pendingMaterialApprovals: [["materials", "view"]], overdueRfis: [["rfis", "view"]], overdueTasks: [["tasks", "view"]],
} as const;
export function allowedReportReads(can: (resource: string, action: string) => boolean) {
  const allowed = new Set(Object.entries(reads).filter(([, requirements]) => requirements.every(([resource, action]) => can(resource, action))).map(([name]) => name));
  if (allowed.size === Object.keys(reads).length && can("finances", "viewAllExpenses") && can("tasks", "viewAll")) allowed.add("latestInsight");
  return allowed;
}
