import { rippleOf, schedule, workingTime, type ScheduleInput, type ScheduleResult, type WorkingCalendar } from "@buildpanda/gantt";
import { shortDate, type GanttChange, type GanttPreview } from "@buildpanda/gantt/react";
import type { Activity } from "@/lib/project-types";

const day = (iso: string) => iso.slice(0, 10);

/**
 * The programme as the scheduling engine sees it, built the same way the
 * server builds it (activities/scheduler.ts engineTasks), so a preview on the
 * chart lands where the saved change will. Cancelled work is left out.
 */
export function engineInput(activities: Activity[], calendar: WorkingCalendar): ScheduleInput | null {
  const live = activities.filter((a) => a.status !== "Cancelled");
  if (live.length === 0) return null;
  const ids = new Set(live.map((a) => a.id));
  const tasks = live.map((a) => {
    const type = a.constraintType ?? "ASAP";
    return {
      id: a.id,
      parentId: a.parentActivityId && ids.has(a.parentActivityId) ? a.parentActivityId : null,
      duration: a.isMilestone ? 0 : Math.max(1, a.durationWorkingDays),
      links: a.predecessors.filter((p) => ids.has(p.activityId)).map((p) => ({ predecessorId: p.activityId, type: p.type, lag: p.lagDays })),
      constraint: type === "ASAP" || !a.constraintDate ? null : { type, date: day(a.constraintDate) },
      manual: a.schedulingMode === "manual" ? { start: day(a.plannedStartAt), finish: day(a.plannedEndAt) } : null,
      actualStart: a.actualStartAt ? day(a.actualStartAt) : null,
      actualFinish: a.actualEndAt ? day(a.actualEndAt) : null,
      percentComplete: a.percentComplete,
    };
  });
  const starts = live.flatMap((a) => [day(a.plannedStartAt), ...(a.constraintDate ? [day(a.constraintDate)] : [])]);
  return { tasks, calendar, projectStart: starts.reduce((x, y) => (x < y ? x : y)) };
}

/** The note shown beside a dragged bar: how far the project finish would move. */
function finishNote(delta: number, finish: string): Pick<GanttPreview, "note" | "tone"> {
  if (delta === 0) return { note: "Project finish unchanged", tone: "default" };
  const days = `${Math.abs(delta)} working ${Math.abs(delta) === 1 ? "day" : "days"}`;
  return delta > 0
    ? { note: `Project finish ${days} later: ${shortDate(finish)}`, tone: "danger" }
    : { note: `Project finish ${days} earlier: ${shortDate(finish)}`, tone: "good" };
}

/**
 * A preview for the chart's drag: where the rows after the dragged one would
 * land and what happens to the finish. Built once per programme; each call
 * schedules the changed copy.
 */
export function programmePreview(activities: Activity[], calendar: WorkingCalendar): ((change: GanttChange) => GanttPreview | null) | undefined {
  const input = engineInput(activities, calendar);
  if (!input) return undefined;
  let before: ScheduleResult | null = null;
  return (change) => {
    if (!input.tasks.some((t) => t.id === change.id)) return null;
    before ??= schedule(input);
    const ripple = rippleOf(input, change, before);
    return { rows: ripple.moved, ...finishNote(ripple.finishDelta, ripple.projectFinish) };
  };
}

/** Working days from one date to another on the project's calendar: positive when `to` is later. */
export function workingDaysBetween(calendar: WorkingCalendar, from: string, to: string): number {
  const time = workingTime(calendar);
  return time.index(to) - time.index(from);
}
