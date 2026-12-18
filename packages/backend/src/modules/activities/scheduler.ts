import { schedule, workingTime, type ScheduleResult, type ScheduleTask } from "@buildpanda/gantt";
import { generateId } from "../../lib/ids.ts";
import { countWorkingDays, isoDate, type WorkingCalendar } from "../../lib/working-days.ts";
import { predecessorsOf } from "./cascade.ts";
import type { ActivitiesRepository, ActivityUpdatePatch } from "./repository.ts";
import type { ActivityRow, ShiftedActivity } from "./types.ts";

export interface SchedulerDeps {
  repository: Pick<ActivitiesRepository, "listByProject" | "update" | "recordEvent" | "findById">;
  calendarFor(projectId: string): Promise<WorkingCalendar>;
  /** Carries moves on to anything anchored to the activities (key dates). */
  onActivitiesShifted?(projectId: string, moves: ShiftedActivity[]): Promise<void>;
}

export interface ProgrammeSchedule {
  result: ScheduleResult;
  rows: ActivityRow[];
  /** Activities whose saved dates differ from where their links and constraints place them. */
  outOfStep: ActivityRow[];
}

const midnight = (date: string) => `${date}T00:00:00.000Z`;

/** A cancelled activity is out of the programme, and links through it are dropped. */
const scheduled = (rows: ActivityRow[]) => rows.filter((row) => row.status !== "Cancelled");

/** The engine's view of the saved activities. Duration comes from the saved dates on the project's calendar. */
export function engineTasks(rows: ActivityRow[], calendar: WorkingCalendar): ScheduleTask[] {
  const ids = new Set(rows.map((row) => row.id));
  return rows.map((row) => {
    const start = isoDate(row.planned_start_at);
    const finish = isoDate(row.planned_end_at);
    const type = row.constraint_type ?? "ASAP";
    return {
      id: row.id,
      parentId: row.parent_activity_id && ids.has(row.parent_activity_id) ? row.parent_activity_id : null,
      duration: row.is_milestone ? 0 : Math.max(1, countWorkingDays(start, finish, calendar)),
      links: predecessorsOf(row)
        .filter((dep) => ids.has(dep.activityId))
        .map((dep) => ({ predecessorId: dep.activityId, type: dep.type, lag: Number(dep.lagDays) || 0 })),
      constraint: type === "ASAP" || !row.constraint_date ? null : { type, date: isoDate(row.constraint_date) },
      manual: row.scheduling_mode === "manual" ? { start, finish } : null,
      actualStart: row.actual_start_at ? isoDate(row.actual_start_at) : null,
      actualFinish: row.actual_end_at ? isoDate(row.actual_end_at) : null,
      percentComplete: Number(row.percent_complete ?? 0),
    };
  });
}

/** The earliest date anything in the programme starts or is pinned to. */
function programmeStart(rows: ActivityRow[]): string {
  const dates = rows.flatMap((row) => [isoDate(row.planned_start_at), ...(row.constraint_date ? [isoDate(row.constraint_date)] : [])]);
  return dates.reduce((a, b) => (a < b ? a : b));
}

/**
 * Where the saved dates should be. Once work starts, its start is the actual
 * start and it keeps its length, as in Microsoft Project; the plan it replaced
 * stays in the baseline. After that first move the length no longer changes.
 */
function target(_row: ActivityRow, task: { start: string; finish: string }): { start: string; finish: string } {
  return { start: task.start, finish: task.finish };
}

function differs(row: ActivityRow, task: { start: string; finish: string }): boolean {
  const want = target(row, task);
  return want.start !== isoDate(row.planned_start_at) || want.finish !== isoDate(row.planned_end_at);
}

export function computeProgramme(rows: ActivityRow[], calendar: WorkingCalendar): ProgrammeSchedule | null {
  const live = scheduled(rows);
  if (live.length === 0) return null;
  const result = schedule({ tasks: engineTasks(live, calendar), calendar, projectStart: programmeStart(live) });
  const byId = new Map(result.tasks.map((task) => [task.id, task]));
  return { result, rows: live, outOfStep: live.filter((row) => differs(row, byId.get(row.id)!)) };
}

export function programmeScheduler(deps: SchedulerDeps) {
  async function load(projectId: string) {
    const [rows, calendar] = await Promise.all([deps.repository.listByProject(projectId), deps.calendarFor(projectId)]);
    return { rows, calendar };
  }

  return {
    async compute(projectId: string): Promise<(ProgrammeSchedule & { calendar: WorkingCalendar }) | null> {
      const { rows, calendar } = await load(projectId);
      const programme = computeProgramme(rows, calendar);
      return programme ? { ...programme, calendar } : null;
    },

    /**
     * Places every activity where its links and constraint put it and saves the
     * dates that moved, each with an event on the activity's record. The first
     * move of an activity stamps its baseline from the dates it had.
     */
    async reschedule(projectId: string, context: { actorId: string | null; summary: string }): Promise<ShiftedActivity[]> {
      const { rows, calendar } = await load(projectId);
      const programme = computeProgramme(rows, calendar);
      if (!programme) return [];
      const time = workingTime(calendar);
      const byId = new Map(programme.result.tasks.map((task) => [task.id, task]));
      const moves: ShiftedActivity[] = [];
      for (const row of programme.outOfStep) {
        const want = target(row, byId.get(row.id)!);
        const before = isoDate(row.planned_end_at);
        const patch: ActivityUpdatePatch = { planned_start_at: midnight(want.start), planned_end_at: midnight(want.finish) };
        if (!row.baseline_start_at) patch.baseline_start_at = new Date(row.planned_start_at).toISOString();
        if (!row.baseline_end_at) patch.baseline_end_at = new Date(row.planned_end_at).toISOString();
        await deps.repository.update(row.id, patch);
        const days = time.index(want.finish) - time.index(before);
        await deps.repository.recordEvent({
          id: generateId("aev"),
          project_id: projectId,
          activity_id: row.id,
          kind: "auto_schedule",
          summary: context.summary,
          days_delta: days,
          delay_id: null,
          actor_id: context.actorId,
        });
        moves.push({ id: row.id, name: row.name, days, plannedEndAt: midnight(want.finish) });
      }
      if (moves.length > 0 && deps.onActivitiesShifted) await deps.onActivitiesShifted(projectId, moves);
      return moves;
    },

    /**
     * Holds an activity at the start it has now, so the next reschedule keeps it
     * there: a delay moved it on purpose. A "must start on" date moves with it.
     */
    async pinStart(activityId: string): Promise<void> {
      const row = await deps.repository.findById(activityId);
      if (!row || row.actual_start_at || row.scheduling_mode === "manual") return;
      const type = row.constraint_type ?? "ASAP";
      if (type !== "ASAP" && type !== "SNET" && type !== "MSO") return;
      await deps.repository.update(row.id, {
        constraint_type: type === "MSO" ? "MSO" : "SNET",
        constraint_date: new Date(row.planned_start_at).toISOString(),
      });
    },
  };
}

export type ProgrammeScheduler = ReturnType<typeof programmeScheduler>;

/** What the programme chart reads: each activity's early and late dates, float and whether it is critical. */
export function scheduleView(programme: (ProgrammeSchedule & { calendar: WorkingCalendar }) | null, calendar: WorkingCalendar) {
  if (!programme) return { projectStart: null, projectFinish: null, calendar, tasks: [], outOfStep: [], problems: [] };
  const byId = new Map(programme.result.tasks.map((task) => [task.id, task]));
  return {
    projectStart: programme.result.projectStart,
    projectFinish: programme.result.projectFinish,
    calendar: programme.calendar,
    tasks: programme.result.tasks.map((t) => ({
      id: t.id, earlyStart: t.earlyStart, earlyFinish: t.earlyFinish, lateStart: t.lateStart, lateFinish: t.lateFinish,
      totalFloat: t.totalFloat, freeFloat: t.freeFloat, critical: t.critical, driver: t.driver,
    })),
    outOfStep: programme.outOfStep.map((row) => {
      const want = target(row, byId.get(row.id)!);
      return { id: row.id, name: row.name, plannedStartAt: isoDate(row.planned_start_at), plannedEndAt: isoDate(row.planned_end_at), start: want.start, finish: want.finish };
    }),
    problems: programme.result.problems.map((p) => ({ activityId: p.taskId, kind: p.kind, message: p.message })),
  };
}
