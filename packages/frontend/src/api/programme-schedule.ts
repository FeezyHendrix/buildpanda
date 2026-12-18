import type { ScheduleDriver } from "@buildpanda/gantt";
import api from "./client";

/** One activity as the schedule places it. Dates are `yyyy-mm-dd`; float is in working days. */
export interface ScheduledActivity {
  id: string;
  earlyStart: string;
  earlyFinish: string;
  lateStart: string;
  lateFinish: string;
  totalFloat: number;
  freeFloat: number;
  critical: boolean;
  /** What placed its start: a link, a pinned date, work begun, a manual date, or the programme start. */
  driver?: ScheduleDriver;
}

/** An activity whose saved dates no longer follow its links and constraint. */
export interface OutOfStepActivity {
  id: string;
  name: string;
  plannedStartAt: string;
  plannedEndAt: string;
  start: string;
  finish: string;
}

export interface ProgrammeSchedule {
  projectStart: string | null;
  projectFinish: string | null;
  calendar: { workingDays: number[]; holidays: string[] };
  tasks: ScheduledActivity[];
  outOfStep: OutOfStepActivity[];
  problems: { activityId: string; kind: string; message: string }[];
}

export const programmeScheduleApi = {
  get: (projectId: string) => api.get<ProgrammeSchedule>(`/projects/${projectId}/programme/schedule`).then((r) => r.data),
  reschedule: (projectId: string) =>
    api.post<{ moved: number }>(`/projects/${projectId}/programme/reschedule`).then((r) => r.data),
};
