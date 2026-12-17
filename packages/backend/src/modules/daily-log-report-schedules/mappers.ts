import type { DeliveryRow, ReportDelivery, ReportFrequency, ReportSchedule, ScheduleRow, ScheduleTiming } from "./types.ts";

const iso = (v: Date | string | null): string | null => (v === null ? null : v instanceof Date ? v.toISOString() : String(v));
const isoDate = (v: Date | string): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export const DEFAULT_TIMING: Omit<ScheduleTiming, "startsOn"> = {
  frequency: "off",
  sendWeekdays: [5],
  siteWeekdays: [1, 2, 3, 4, 5, 6],
  sendHour: 18,
};

export function defaultSchedule(today: string): ReportSchedule {
  return {
    ...DEFAULT_TIMING,
    startsOn: today,
    contributorIds: [],
    recipientIds: [],
    externalEmails: [],
    lastSentFor: null,
    lastSentAt: null,
    updatedAt: null,
    updatedByName: null,
  };
}

export function toSchedule(row: ScheduleRow): ReportSchedule {
  return {
    frequency: row.frequency,
    sendWeekdays: row.send_weekdays,
    siteWeekdays: row.site_weekdays,
    sendHour: row.send_hour,
    startsOn: isoDate(row.starts_on),
    contributorIds: row.contributor_user_ids,
    recipientIds: row.recipient_user_ids,
    externalEmails: row.external_emails,
    lastSentFor: row.last_sent_for === null ? null : isoDate(row.last_sent_for),
    lastSentAt: iso(row.last_sent_at),
    updatedAt: iso(row.updated_at),
    updatedByName: row.updated_by_name ?? null,
  };
}

export function toDelivery(row: DeliveryRow): ReportDelivery {
  return {
    id: row.id,
    rangeFrom: isoDate(row.range_from),
    rangeTo: isoDate(row.range_to),
    trigger: row.trigger,
    status: row.status,
    recipientCount: row.recipients.filter((r) => r.sent).length,
    missed: row.missed,
    daysLogged: row.days_logged,
    sentAt: iso(row.sent_at) ?? "",
    sentByName: row.sent_by_name ?? null,
  };
}

/** The name printed on the report and in the email subject. */
export const FREQUENCY_LABEL: Record<ReportFrequency, string> = {
  off: "Site",
  daily: "Daily",
  weekly: "Weekly",
  fortnightly: "Fortnightly",
  monthly: "Monthly",
  custom: "Site",
};

/** What the issued-report record calls the period. */
export const FREQUENCY_KIND: Record<ReportFrequency, string> = {
  off: "custom",
  daily: "daily",
  weekly: "weekly",
  fortnightly: "fortnightly",
  monthly: "monthly",
  custom: "custom",
};
