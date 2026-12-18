/** Dates are calendar days written `yyyy-mm-dd`. Durations and lags are counted in working days. */
export type IsoDate = string;

/** Finish-to-start, start-to-start, finish-to-finish, start-to-finish: the four links Microsoft Project offers. */
export const LINK_TYPES = ["FS", "SS", "FF", "SF"] as const;
export type LinkType = (typeof LINK_TYPES)[number];

export interface Link {
  /** The task that must happen first. */
  predecessorId: string;
  type: LinkType;
  /** Working days of wait after the link point; negative is a lead (overlap). */
  lag: number;
}

/**
 * When a task may be placed, as in Microsoft Project:
 * ASAP as soon as possible, SNET start no earlier than, SNLT start no later than,
 * FNET finish no earlier than, FNLT finish no later than, MSO must start on, MFO must finish on.
 */
export const CONSTRAINT_TYPES = ["ASAP", "SNET", "SNLT", "FNET", "FNLT", "MSO", "MFO"] as const;
export type ConstraintType = (typeof CONSTRAINT_TYPES)[number];

export interface Constraint {
  type: ConstraintType;
  /** Required for every type except ASAP. */
  date?: IsoDate | null;
}

export interface WorkingCalendar {
  /** Day-of-week numbers the work happens on: 0 is Sunday, 6 is Saturday. */
  workingDays: readonly number[];
  /** Whole days off, such as public holidays. */
  holidays?: readonly IsoDate[];
}

export interface ScheduleTask {
  id: string;
  /** The summary this task sits under. A task with tasks under it is a summary and is rolled up, not scheduled. */
  parentId?: string | null;
  /** Working days of work. 0 makes a milestone. */
  duration: number;
  links?: readonly Link[];
  constraint?: Constraint | null;
  /** Manually scheduled: the task keeps these dates and only pushes the tasks after it. */
  manual?: { start: IsoDate; finish: IsoDate } | null;
  actualStart?: IsoDate | null;
  actualFinish?: IsoDate | null;
  percentComplete?: number;
}

export interface ScheduleInput {
  tasks: readonly ScheduleTask[];
  calendar: WorkingCalendar;
  /** Where a task with no links and no constraint begins. */
  projectStart: IsoDate;
}

/**
 * What placed a task's start, so a person can be told why it is there:
 * a link from the task named, a constraint date, work that has begun, a
 * manually scheduled date, or the start of the programme.
 */
export type ScheduleDriver =
  | { kind: "link"; predecessorId: string; type: LinkType; lag: number }
  | { kind: "constraint"; type: ConstraintType; date: IsoDate }
  | { kind: "actual"; date: IsoDate }
  | { kind: "manual" }
  | { kind: "start" }
  | { kind: "summary" };

export interface ScheduledTask {
  id: string;
  start: IsoDate;
  finish: IsoDate;
  /** Working days; 0 for a milestone. */
  duration: number;
  earlyStart: IsoDate;
  earlyFinish: IsoDate;
  lateStart: IsoDate;
  lateFinish: IsoDate;
  /** Working days the task can slip before the project finish moves. Negative when a constraint cannot be met. */
  totalFloat: number;
  /** Working days the task can slip before any task after it moves. */
  freeFloat: number;
  critical: boolean;
  summary: boolean;
  milestone: boolean;
  /** What placed its start. */
  driver: ScheduleDriver;
}

export type ScheduleProblemKind = "loop" | "constraint" | "unknown-predecessor";

export interface ScheduleProblem {
  taskId: string;
  kind: ScheduleProblemKind;
  message: string;
}

export interface ScheduleResult {
  tasks: ScheduledTask[];
  projectStart: IsoDate;
  projectFinish: IsoDate;
  problems: ScheduleProblem[];
}
