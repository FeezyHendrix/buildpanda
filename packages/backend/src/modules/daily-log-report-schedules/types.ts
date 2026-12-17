export const REPORT_FREQUENCIES = ["off", "daily", "weekly", "fortnightly", "monthly", "custom"] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

export const DELIVERY_STATUSES = ["sent", "partial", "failed"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const DELIVERY_TRIGGERS = ["schedule", "manual"] as const;
export type DeliveryTrigger = (typeof DELIVERY_TRIGGERS)[number];

/** ISO weekdays: 1 is Monday, 7 is Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** The part of a schedule that decides when a report goes out and what it covers. */
export interface ScheduleTiming {
  frequency: ReportFrequency;
  sendWeekdays: number[];
  siteWeekdays: number[];
  sendHour: number;
  /** Anchors the fortnight: a fortnightly report goes out on even weeks from this date. */
  startsOn: string;
}

export interface ReportWindow {
  from: string;
  to: string;
}

export interface ScheduleRow {
  id: string;
  project_id: string;
  frequency: ReportFrequency;
  send_weekdays: number[];
  site_weekdays: number[];
  send_hour: number;
  contributor_user_ids: string[];
  recipient_user_ids: string[];
  external_emails: string[];
  starts_on: Date | string;
  last_sent_for: Date | string | null;
  last_sent_at: Date | string | null;
  updated_by_id: string | null;
  updated_by_name?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ReportSchedule extends ScheduleTiming {
  contributorIds: string[];
  recipientIds: string[];
  externalEmails: string[];
  lastSentFor: string | null;
  lastSentAt: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
}

/** Someone who may be asked to log or to receive the report: in the workspace or on the project. */
export interface SchedulePerson {
  userId: string;
  name: string;
  email: string;
  inWorkspace: boolean;
  onProject: boolean;
}

export interface SaveScheduleInput {
  frequency: ReportFrequency;
  sendWeekdays: number[];
  siteWeekdays: number[];
  sendHour: number;
  contributorIds: string[];
  recipientIds: string[];
  externalEmails: string[];
}

export interface MissedLogging {
  userId: string;
  name: string;
  dates: string[];
}

export interface DeliveryRecipient {
  email: string;
  name: string;
  userId: string | null;
  sent: boolean;
}

export interface DeliveryRow {
  id: string;
  project_id: string;
  range_from: Date | string;
  range_to: Date | string;
  trigger: DeliveryTrigger;
  status: DeliveryStatus;
  recipients: DeliveryRecipient[];
  missed: MissedLogging[];
  days_logged: number;
  file_name: string | null;
  error: string | null;
  sent_by_id: string | null;
  sent_by_name?: string | null;
  sent_at: Date | string;
}

export interface ReportDelivery {
  id: string;
  rangeFrom: string;
  rangeTo: string;
  trigger: DeliveryTrigger;
  status: DeliveryStatus;
  recipientCount: number;
  missed: MissedLogging[];
  daysLogged: number;
  sentAt: string;
  sentByName: string | null;
}

export interface ScheduleView {
  schedule: ReportSchedule;
  people: SchedulePerson[];
  deliveries: ReportDelivery[];
}

/** One built report, ready to attach: the daily PDF or the period document. */
export interface BuiltReport {
  attachment: { content: Buffer; name: string; mimeType: string } | null;
  daysLogged: number;
  missed: MissedLogging[];
}

export interface ScheduleProject {
  id: string;
  name: string;
  owner_id: string | null;
  organization_id: string | null;
}

export interface ReportFile {
  content: Buffer;
  name: string;
  mimeType: string;
}

/** What delivery needs from the daily log module and the mailer; tests pass fakes. */
export interface ReportBuilders {
  listDays(projectId: string, from: string, to: string): Promise<import("../daily-logs/types.ts").DailyLogDay[]>;
  /** One day as the daily PDF. Throws a BadRequestError on a project with several buildings. */
  dailyPdf(projectId: string, date: string): Promise<ReportFile>;
  periodDocx(projectId: string, window: ReportWindow & { rangeLabel: string; label: string; kind: string }, actor: { id: string; name: string | null } | null): Promise<ReportFile>;
  sendEmail(options: { to: string; toName: string; subject: string; html: string; attachments?: ReportFile[] }): Promise<void>;
}

export interface ReportActor {
  id: string;
  name: string | null;
}
