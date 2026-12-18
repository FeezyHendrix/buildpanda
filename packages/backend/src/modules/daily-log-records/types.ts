export const ESCALATION_PRIORITIES = ["normal", "urgent"] as const;
export type EscalationPriority = (typeof ESCALATION_PRIORITIES)[number];

export const ESCALATION_STATUSES = ["open", "resolved"] as const;
export type EscalationStatus = (typeof ESCALATION_STATUSES)[number];

export const MAX_VISITORS = 50;
export const MAX_ESCALATIONS = 20;

/** A person who came to site that day and was not on the crew. */
export interface VisitorInput {
  name: string;
  company?: string | null;
  purpose?: string | null;
  /** 24-hour "HH:MM". */
  timeIn?: string | null;
  timeOut?: string | null;
}

/** An issue the writer raises above site level, written as its own item, not inside the narrative. */
export interface EscalationInput {
  title: string;
  details?: string | null;
  priority?: EscalationPriority;
  /** Someone on the project; left empty, it goes to the project's managers. */
  escalatedToId?: string | null;
}

export interface EntryRecordsInput {
  visitors?: VisitorInput[];
  escalations?: EscalationInput[];
}

export interface DailyLogVisitor {
  id: string;
  name: string;
  company: string | null;
  purpose: string | null;
  timeIn: string | null;
  timeOut: string | null;
}

export interface DailyLogEscalation {
  id: string;
  entryId: string;
  logDate: string;
  title: string;
  details: string | null;
  priority: EscalationPriority;
  escalatedToId: string | null;
  escalatedToName: string | null;
  raisedById: string | null;
  raisedByName: string;
  status: EscalationStatus;
  resolution: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface EntryRecords {
  visitors: DailyLogVisitor[];
  escalations: DailyLogEscalation[];
}

export interface VisitorRow {
  id: string;
  project_id: string;
  entry_id: string;
  name: string;
  company: string | null;
  purpose: string | null;
  time_in: string | null;
  time_out: string | null;
  created_at?: Date | string;
}

export interface EscalationRow {
  id: string;
  project_id: string;
  entry_id: string;
  log_date: Date | string;
  title: string;
  details: string | null;
  priority: EscalationPriority;
  escalated_to_id: string | null;
  escalated_to_name?: string | null;
  raised_by_id: string | null;
  raised_by_name: string;
  status: EscalationStatus;
  resolution: string | null;
  resolved_by_id: string | null;
  resolved_by_name: string | null;
  resolved_at: Date | string | null;
  created_at?: Date | string;
}

export interface RecordsPerson {
  id: string;
  name: string;
}

export interface RecordsNotice {
  title: string;
  body: string;
  projectId: string;
}

export interface DailyLogRecordsDeps {
  /** People on the project who hold resource:action there. */
  peopleWith(projectId: string, resource: string, action: string): Promise<RecordsPerson[]>;
  notifyEscalation(userId: string, notice: RecordsNotice): Promise<void>;
  notifyResolved(userId: string, notice: RecordsNotice): Promise<void>;
}

/** A visitor row checked and trimmed, before the entry exists. */
export interface PreparedVisitor {
  name: string;
  company: string | null;
  purpose: string | null;
  timeIn: string | null;
  timeOut: string | null;
}

export interface PreparedEscalation {
  title: string;
  details: string | null;
  priority: EscalationPriority;
  escalatedToId: string | null;
  escalatedToName: string | null;
}

export interface PreparedRecords {
  visitors: PreparedVisitor[];
  escalations: PreparedEscalation[];
}
