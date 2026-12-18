import type { TemplateField, TemplateResponses } from "../daily-log-templates/types.ts";
import type { DailyLogEscalation, DailyLogVisitor, EscalationInput, VisitorInput } from "../daily-log-records/types.ts";

export type WeatherCondition =
  | "Sunny"
  | "Cloudy"
  | "Rain"
  | "Storm"
  | "Fog"
  | "ExtremeHeat";

export interface DailyLogActivityLink {
  activityId: string;
  activityName: string;
  hoursLogged: number;
  /** Quantity put in place that day, in the activity's unit, when it was recorded. */
  quantityDone: number | null;
}

export interface DailyLog {
  buildingId: string;
  projectId: string;
  logDate: string;
  weatherCondition: WeatherCondition | null;
  temperatureC: number | null;
  precipitationMm: number | null;
  windKph: number | null;
  workersExpected: number;
  workersPresent: number;
  totalHours: number;
  summary: string | null;
  summaryHtml: string | null;
  activities: DailyLogActivityLink[];
  voidedAt: string | null;
  voidedById: string | null;
  voidedByName: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLogRow {
  project_id: string;
  building_id: string;
  log_date: Date | string;
  weather_condition: WeatherCondition | null;
  temperature_c: string | null;
  precipitation_mm: string | null;
  wind_kph: string | null;
  workers_expected: number;
  workers_present: number;
  total_hours: string;
  summary: string | null;
  summary_html: string | null;
  created_by_id: string | null;
  voided_at: Date | string | null;
  voided_by_id: string | null;
  void_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface DailyLogActivityRow {
  project_id: string;
  building_id: string;
  log_date: Date | string;
  activity_id: string;
  hours_logged: string;
  quantity_done?: string | null;
}

export interface UpsertDailyLogInput {
  buildingId?: string | null;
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

export interface LinkActivityInput {
  activityId: string;
  hoursLogged: number;
  /** Quantity put in place that day, in the activity's unit. */
  quantityDone?: number | null;
  /**
   * Off unless the site agent asks for it. The Updates feed is the client-facing
   * channel; one week of diary auto-posted 13 "Site work logged" items before a
   * single real update was written (finding F52).
   */
  postUpdate?: boolean;
}

export interface DailyLogEntryVoid {
  id: string;
  reason: string;
  voidedById: string | null;
  voidedByName: string;
  voidedAt: string;
}

export interface DailyLogEntry {
  buildingId: string;
  id: string;
  projectId: string;
  logDate: string;
  authorId: string | null;
  authorName: string;
  authorRole: string;
  bodyHtml: string | null;
  bodyText: string | null;
  /** Set when the entry was filled from a template; the fields are those it was filled against. */
  templateId: string | null;
  templateName: string | null;
  templateFields: TemplateField[] | null;
  responses: TemplateResponses | null;
  voids: DailyLogEntryVoid[];
  voided: boolean;
  /** People who came to site, listed with the entry. */
  visitors: DailyLogVisitor[];
  /** Issues raised above site level, each its own item with its own status. */
  escalations: DailyLogEscalation[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyLogEntryRow {
  id: string;
  project_id: string;
  building_id: string;
  log_date: Date | string;
  author_id: string | null;
  author_name: string;
  author_role: string;
  body_html: string | null;
  body_text: string | null;
  template_id: string | null;
  template_name: string | null;
  template_fields: TemplateField[] | null;
  responses: TemplateResponses | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface DailyLogEntryVoidRow {
  id: string;
  entry_id: string;
  reason: string;
  voided_by_id: string | null;
  voided_by_name: string;
  voided_at: Date | string;
}

export interface CreateDailyLogEntryInput {
  /** Free-form body, or the notes and photos added under a template form. */
  bodyHtml?: string | null;
  bodyText?: string | null;
  buildingId?: string | null;
  templateId?: string | null;
  responses?: TemplateResponses;
  visitors?: VisitorInput[];
  escalations?: EscalationInput[];
}

/** What the template module hands back for a filled form, as stored on the entry. */
export interface FilledEntryForm {
  templateId: string;
  templateName: string;
  fields: TemplateField[];
  responses: TemplateResponses;
  html: string;
  text: string;
}

export interface DailyLogDay {
  recorded?: boolean;
  summary: string | null;
  buildingId: string;
  projectId: string;
  logDate: string;
  weatherCondition: WeatherCondition | null;
  temperatureC: number | null;
  precipitationMm: number | null;
  windKph: number | null;
  workersExpected: number;
  workersPresent: number;
  totalHours: number;
  activities: DailyLogActivityLink[];
  entries: DailyLogEntry[];
  voidedAt: string | null;
}

/** Records a diary entry can point at: each one has its own page and its own permission. */
export const FOLLOW_UP_KINDS = ["crew", "delivery", "materialRequest", "expense", "invoice", "inspection", "rfi", "risk", "lookAhead", "task"] as const;
export type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];

/** Something the entry mentions that the project has no record of yet. */
export interface FollowUpSuggestion {
  kind: FollowUpKind;
  /** What to record, in the writer's own terms: "200 bags of cement from Dangote". */
  title: string;
  /** The words in the entry that prompted it. */
  evidence: string;
  /** Details read from the entry, used to fill in the form that records it. Only what the entry states. */
  fields: Record<string, string | number>;
}

/**
 * For each kind the caller may record, what the project already holds around
 * the log date. A kind that is absent is one the caller cannot record, so it is
 * never looked for and never suggested.
 */
export type FollowUpSources = Partial<Record<FollowUpKind, () => Promise<string[]>>>;
