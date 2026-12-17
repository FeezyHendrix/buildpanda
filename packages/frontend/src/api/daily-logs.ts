import api from "./client";
import type {
  DailyLog,
  DailyLogDay,
  DailyLogEntry,
  ReportPeriod,
  WeatherCondition,
} from "@/lib/project-types";
import type { TemplateResponses } from "./daily-log-templates";
import type { EscalationDraft, VisitorDraft } from "./daily-log-records";

/** Free-form: bodyHtml. From a template: templateId + responses, bodyHtml as optional notes. */
export interface NewDailyLogEntry {
  bodyHtml: string | null;
  bodyText?: string | null;
  templateId?: string;
  responses?: TemplateResponses;
  visitors?: VisitorDraft[];
  escalations?: EscalationDraft[];
}

export type FollowUpKind = "crew" | "delivery" | "materialRequest" | "expense" | "invoice" | "inspection" | "rfi" | "risk" | "lookAhead" | "task";

/** Something a saved entry mentions that the project has no record of yet. */
export interface FollowUpSuggestion {
  kind: FollowUpKind;
  title: string;
  evidence: string;
  /** Details the server read from the entry, for the form that records it. */
  fields: Record<string, string | number>;
}

export interface AddDailyLogEntryInput extends NewDailyLogEntry {
  projectId: string;
  logDate: string;
}

export interface VoidDailyLogEntryInput {
  projectId: string;
  logDate: string;
  entryId: string;
  reason: string;
}

export interface UpsertDailyLogInput {
  projectId: string;
  logDate: string;
  weatherCondition?: WeatherCondition | null;
  temperatureC?: number | null;
  precipitationMm?: number | null;
  windKph?: number | null;
  workersExpected?: number;
  workersPresent?: number;
  totalHours?: number;
  summary?: string | null;
  summaryHtml?: string | null;
}

export interface LinkDailyLogActivityInput {
  projectId: string;
  logDate: string;
  activityId: string;
  hoursLogged: number;
  /** Quantity put in place that day, in the activity's unit. */
  quantityDone?: number | null;
  /** Opt-in: also post a client-facing "site work logged" update. */
  postUpdate?: boolean;
}

export interface VoidDailyLogInput {
  projectId: string;
  logDate: string;
  reason: string;
}

/**
 * How much of the site diary is there, measured on the project's own working
 * calendar. One figure, served once, so no page has to guess at a second one.
 */
export interface DailyLogCoverage {
  /** First day counted: the works start date, or the first log if work started earlier. */
  from: string | null;
  /** Last day counted: yesterday — today is not missed until it is over. */
  to: string | null;
  workingDays: number;
  daysLogged: number;
  daysMissed: number;
  missedDates: string[];
  /** The calendar the count was made on: weekday numbers (0 = Sunday) and holidays. */
  calendar: { workingDays: number[]; holidays: string[] };
}

export const dailyLogsApi = {
  list: (projectId: string, range?: { from?: string; to?: string }, buildingId?: string) =>
    api
      .get<DailyLogDay[]>(`/projects/${projectId}/daily-logs`, {
        params: range || buildingId ? { ...range, ...(buildingId ? { buildingId } : {}) } : undefined,
      })
      .then((r) => r.data),

  coverage: (projectId: string, buildingId?: string) =>
    api
      .get<DailyLogCoverage>(`/projects/${projectId}/daily-logs/coverage`, {
        params: buildingId ? { buildingId } : undefined,
      })
      .then((r) => r.data),

  addEntry: (projectId: string, logDate: string, body: NewDailyLogEntry) =>
    api.post<DailyLogEntry>(`/projects/${projectId}/daily-logs/${logDate}/entries`, body).then((r) => r.data),

  /** Reads the saved entry on the server; only kinds the caller may record come back. */
  followUps: (projectId: string, logDate: string, entryId: string) =>
    api
      .post<{ suggestions: FollowUpSuggestion[] }>(`/projects/${projectId}/daily-logs/${logDate}/entries/${entryId}/follow-ups`)
      .then((r) => r.data.suggestions),

  voidEntry: (projectId: string, logDate: string, entryId: string, body: { reason: string }) =>
    api.post<DailyLogEntry>(`/projects/${projectId}/daily-logs/${logDate}/entries/${entryId}/void`, body).then((r) => r.data),

  detail: (projectId: string, date: string) =>
    api.get<DailyLogDay>(`/projects/${projectId}/daily-logs/${date}/day`).then((r) => r.data),

  upsert: (projectId: string, logDate: string, body: Omit<UpsertDailyLogInput, "projectId" | "logDate">) =>
    api.put<DailyLog>(`/projects/${projectId}/daily-logs/${logDate}`, body).then((r) => r.data),

  linkActivity: (
    projectId: string,
    logDate: string,
    body: { activityId: string; hoursLogged: number; quantityDone?: number | null; postUpdate?: boolean },
  ) =>
    api.post<{ projectId: string; logDate: string; activityId: string; hoursLogged: number }>(
      `/projects/${projectId}/daily-logs/${logDate}/activities`,
      body,
    ).then((r) => r.data),

  voidLog: (projectId: string, logDate: string, body: { reason: string }) =>
    api.post<DailyLog>(`/projects/${projectId}/daily-logs/${logDate}/void`, body).then((r) => r.data),

  downloadReport: (projectId: string, logDate: string) =>
    api.get<Blob>(`/projects/${projectId}/daily-logs/${logDate}/report`, { responseType: "blob" }).then((r) => r.data),

  emailReport: (projectId: string, logDate: string, email?: string) =>
    api.post<{ sentTo: string; logDate: string }>(
      `/projects/${projectId}/daily-logs/${logDate}/report/email`,
      email ? { email } : {},
    ).then((r) => r.data),

  downloadPeriodReport: (projectId: string, period: ReportPeriod, date: string) =>
    api.get<Blob>(`/projects/${projectId}/daily-logs/period-report`, {
      params: { period, date },
      responseType: "blob",
    }).then((r) => r.data),
};
