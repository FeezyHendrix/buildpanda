/** How a project turns its daily logs into activity percentages. */
export const PROGRESS_METHODS = ["ai_log", "quantity", "hours"] as const;
export type ProgressMethod = (typeof PROGRESS_METHODS)[number];

/** Where a recorded change came from. `manual` is a person editing the activity. */
export const PROGRESS_SOURCES = ["panda_ai", "quantity", "hours", "manual"] as const;
export type ProgressSource = (typeof PROGRESS_SOURCES)[number];

export interface ProgressActivityRow {
  id: string;
  name: string;
  phase_name: string | null;
  status: string;
  percent_complete: string | number;
  planned_quantity: string | number | null;
  quantity_unit: string | null;
  planned_hours: string | number | null;
}

export interface ProgressActivity {
  id: string;
  name: string;
  phaseName: string | null;
  status: string;
  percentComplete: number;
  plannedQuantity: number | null;
  quantityUnit: string | null;
  plannedHours: number | null;
}

export interface ProgressEventRow {
  id: string;
  project_id: string;
  activity_id: string;
  activity_name?: string;
  source: ProgressSource;
  percent_before: string | number;
  percent_after: string | number;
  quantity_done: string | number | null;
  log_date: string | null;
  entry_id: string | null;
  evidence: string | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: Date | string;
}

export interface ProgressEvent {
  id: string;
  activityId: string;
  activityName: string | null;
  source: ProgressSource;
  percentBefore: number;
  percentAfter: number;
  quantityDone: number | null;
  logDate: string | null;
  evidence: string | null;
  actorName: string | null;
  createdAt: string;
}

/** What Panda AI read about one activity in one diary entry. */
export interface ProgressReading {
  activityId: string;
  percentComplete: number | null;
  quantityDone: number | null;
  evidence: string;
}

export interface ProgressEntry {
  id: string;
  project_id: string;
  log_date: string;
  body_text: string | null;
  author_id: string | null;
  author_name: string | null;
}

export interface ActivityProgressJobData {
  projectId: string;
  logDate: string;
  /** A diary entry to read; Panda AI reads it under ai_log, and for quantities under quantity. */
  entryId?: string;
  /** An activity whose hours or quantity were just logged. */
  activityId?: string;
}

export interface ProgressSettingsView {
  method: ProgressMethod;
  updatedAt: string | null;
  updatedByName: string | null;
  events: ProgressEvent[];
}
