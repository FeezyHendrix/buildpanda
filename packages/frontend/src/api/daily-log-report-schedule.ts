import api from "./client";

export const REPORT_FREQUENCIES = ["off", "daily", "weekly", "fortnightly", "monthly", "custom"] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

export interface ReportSchedule {
  frequency: ReportFrequency;
  /** ISO weekdays, 1 is Monday. One day for weekly and fortnightly, any for custom. */
  sendWeekdays: number[];
  /** The days people are expected to log; a daily report goes out on each. */
  siteWeekdays: number[];
  /** Hour on site, 0 to 23. */
  sendHour: number;
  startsOn: string;
  contributorIds: string[];
  recipientIds: string[];
  externalEmails: string[];
  lastSentFor: string | null;
  lastSentAt: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface SchedulePerson {
  userId: string;
  name: string;
  email: string;
  inWorkspace: boolean;
  onProject: boolean;
}

export interface ReportDelivery {
  id: string;
  rangeFrom: string;
  rangeTo: string;
  trigger: "schedule" | "manual";
  status: "sent" | "partial" | "failed";
  recipientCount: number;
  missed: { userId: string; name: string; dates: string[] }[];
  daysLogged: number;
  sentAt: string;
  sentByName: string | null;
}

export interface ReportScheduleView {
  schedule: ReportSchedule;
  people: SchedulePerson[];
  deliveries: ReportDelivery[];
}

export type SaveReportScheduleInput = Pick<
  ReportSchedule,
  "frequency" | "sendWeekdays" | "siteWeekdays" | "sendHour" | "contributorIds" | "recipientIds" | "externalEmails"
>;

export const dailyLogReportScheduleApi = {
  get: (projectId: string) =>
    api.get<ReportScheduleView>(`/projects/${projectId}/daily-log-report-schedule`).then((r) => r.data),
  save: (projectId: string, body: SaveReportScheduleInput) =>
    api.put<ReportScheduleView>(`/projects/${projectId}/daily-log-report-schedule`, body).then((r) => r.data),
  sendNow: (projectId: string) =>
    api.post<ReportDelivery>(`/projects/${projectId}/daily-log-report-schedule/send`).then((r) => r.data),
};
