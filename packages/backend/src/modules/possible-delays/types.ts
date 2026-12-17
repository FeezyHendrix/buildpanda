import type { RaiseDelayInput } from "../activities/types.ts";

export const POSSIBLE_DELAY_STATUSES = ["pending", "confirmed", "dismissed"] as const;
export type PossibleDelayStatus = (typeof POSSIBLE_DELAY_STATUSES)[number];

/** What Panda AI read in one entry: work that was held up, and why. */
export interface DelayReading {
  activityId: string;
  reasonCode: string;
  /** One line in plain words: "Rain stopped blockwork on the first floor". */
  summary: string;
  /** The entry's own words, copied exactly. */
  evidence: string;
  /** Only when the entry states it. */
  daysLost: number | null;
}

export interface DelayActivity {
  id: string;
  name: string;
  phaseName: string | null;
}

export interface DelayReasonOption {
  code: string;
  name: string;
  category: string;
}

export interface DelayEntry {
  id: string;
  project_id: string;
  log_date: string;
  body_text: string | null;
  author_name: string | null;
}

export interface PossibleDelayRow {
  id: string;
  project_id: string;
  activity_id: string;
  activity_name?: string;
  entry_id: string;
  author_name?: string | null;
  log_date: Date | string;
  reason_code: string;
  reason_name?: string | null;
  summary: string;
  evidence: string;
  days_lost: number | null;
  status: PossibleDelayStatus;
  delay_id: string | null;
  decided_by_id: string | null;
  decided_by_name: string | null;
  decided_at: Date | string | null;
  created_at?: Date | string;
}

export interface PossibleDelay {
  id: string;
  activityId: string;
  activityName: string;
  entryId: string;
  /** Who wrote the log entry it was read from. */
  writtenBy: string | null;
  logDate: string;
  reasonCode: string;
  reasonName: string;
  summary: string;
  evidence: string;
  daysLost: number | null;
  status: PossibleDelayStatus;
  delayId: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface PossibleDelaysJobData {
  projectId: string;
  entryId: string;
}

export interface PossibleDelaysDeps {
  read(entryText: string, logDate: string, activities: DelayActivity[], reasons: DelayReasonOption[]): Promise<DelayReading[]>;
  /** The schedule managers who decide, told once per entry. */
  notifyManagers(projectId: string, notice: { title: string; body: string }): Promise<void>;
  /** Records it in the delay register through the activities module, which moves the programme. */
  raiseDelay(projectId: string, activityId: string, input: RaiseDelayInput, actor: { id: string; name: string }): Promise<{ id: string }>;
}
