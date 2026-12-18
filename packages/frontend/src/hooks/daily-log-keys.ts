// Query keys for the daily log, its templates and its scheduled report.
export const dailyLogKeys = {
  all: (projectId: string) => ["projects", projectId, "daily-logs"] as const,
  list: (projectId: string, range?: { from?: string; to?: string }, buildingId?: string) =>
    range
      ? ([...dailyLogKeys.all(projectId), "list", range, buildingId ?? "all"] as const)
      : ([...dailyLogKeys.all(projectId), "list", buildingId ?? "all"] as const),
  detail: (projectId: string, date: string) =>
    [...dailyLogKeys.all(projectId), "detail", date] as const,
  coverage: (projectId: string, buildingId?: string) =>
    [...dailyLogKeys.all(projectId), "coverage", buildingId ?? "all"] as const,
};

export const dailyLogReportScheduleKeys = {
  detail: (projectId: string) => ["projects", projectId, "daily-log-report-schedule"] as const,
};

export const dailyLogTemplateKeys = {
  all: (projectId: string) => ["projects", projectId, "daily-log-templates"] as const,
  list: (projectId: string, includeArchived: boolean) =>
    [...dailyLogTemplateKeys.all(projectId), "list", { includeArchived }] as const,
};

export const activityProgressKeys = {
  all: (projectId: string) => ["projects", projectId, "activity-progress"] as const,
  history: (projectId: string, activityId: string) => [...activityProgressKeys.all(projectId), "history", activityId] as const,
};

export const dailyLogRecordKeys = {
  escalations: (projectId: string, status?: string) => ["projects", projectId, "daily-log-escalations", status ?? "all"] as const,
  allEscalations: (projectId: string) => ["projects", projectId, "daily-log-escalations"] as const,
  recipients: (projectId: string) => ["projects", projectId, "daily-log-escalation-recipients"] as const,
};

export const possibleDelayKeys = {
  all: (projectId: string) => ["projects", projectId, "possible-delays"] as const,
  list: (projectId: string, status?: string) => ["projects", projectId, "possible-delays", status ?? "all"] as const,
};
