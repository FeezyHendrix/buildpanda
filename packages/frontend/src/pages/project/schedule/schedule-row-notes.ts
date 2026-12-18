import { constraintWords, type WorkingCalendar } from "@buildpanda/gantt";
import { shortDate, type GanttIndicator, type GanttMarker } from "@buildpanda/gantt/react";
import type { ScheduledActivity } from "@/api/programme-schedule";
import type { Activity, KeyDate } from "@/lib/project-types";
import { workingDaysBetween } from "./schedule-engine";
import { delayBarEnd } from "./schedule-utils";

const day = (iso: string) => iso.slice(0, 10);
const norm = (text: string) => text.trim().toLowerCase();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Which activity delivers each key date: the one it is linked to, or else a
 * milestone (then any activity) with the same name. A key date that matches
 * nothing is left over, and the chart lists it on its own.
 */
export function placeKeyDates(keyDates: KeyDate[], activities: Activity[]) {
  const ids = new Set(activities.map((a) => a.id));
  const byName = new Map<string, string>();
  for (const a of [...activities].sort((x, y) => Number(y.isMilestone) - Number(x.isMilestone))) {
    if (!byName.has(norm(a.name))) byName.set(norm(a.name), a.id);
  }
  const onActivity = new Map<string, KeyDate[]>();
  const loose: KeyDate[] = [];
  for (const keyDate of keyDates) {
    const id = keyDate.linkedActivityId && ids.has(keyDate.linkedActivityId) ? keyDate.linkedActivityId : byName.get(norm(keyDate.label));
    if (id) onActivity.set(id, [...(onActivity.get(id) ?? []), keyDate]);
    else loose.push(keyDate);
  }
  return { onActivity, loose };
}

/** Working days the plan finishes after a key date: 0 or less is on time. */
export function keyDateGap(keyDate: KeyDate, finish: string, calendar: WorkingCalendar): number | null {
  if (!keyDate.targetDate || keyDate.status === "Met") return null;
  return workingDaysBetween(calendar, day(keyDate.targetDate), finish);
}

/** One sentence on how the plan stands against a key date. */
export function keyDateSentence(keyDate: KeyDate, finish: string, calendar: WorkingCalendar): string {
  const kind = keyDate.isContractual ? "Contract date" : "Key date";
  const target = keyDate.targetDate ? shortDate(day(keyDate.targetDate)) : "no date set";
  if (keyDate.status === "Met") return `${kind} ${keyDate.label} (${target}) was met${keyDate.actualDate ? ` on ${shortDate(day(keyDate.actualDate))}` : ""}.`;
  const gap = keyDateGap(keyDate, finish, calendar);
  if (gap === null) return `${kind} ${keyDate.label}: ${target}.`;
  if (gap <= 0) return `${kind} ${keyDate.label} (${target}): the plan finishes on time.`;
  return `${kind} ${keyDate.label} (${target}): the plan finishes ${plural(gap, "working day")} after it.`;
}

/** The predecessors this activity started before they finished: work done out of order. */
export function startedEarly(activity: Activity, byId: Map<string, Activity>): Activity[] {
  if (!activity.actualStartAt) return [];
  const started = day(activity.actualStartAt);
  return activity.predecessors.flatMap((link) => {
    const before = byId.get(link.activityId);
    if (!before || link.type !== "FS") return [];
    const finished = before.actualEndAt ? day(before.actualEndAt) : null;
    return !finished || finished > started ? [before] : [];
  });
}

interface NoteContext {
  byId: Map<string, Activity>;
  task: ScheduledActivity | undefined;
  keyDates: KeyDate[];
  finish: string;
  calendar: WorkingCalendar;
}

/** Delays as hatched stretches and key dates as finish-by arrows, on the activity's own row. */
export function rowMarkers(activity: Activity, { keyDates, finish, calendar }: NoteContext): GanttMarker[] {
  const markers: GanttMarker[] = [];
  for (const delay of activity.delays) {
    const end = delayBarEnd(delay);
    if (!end) continue;
    const last = new Date(Math.max(new Date(delay.startedAt).getTime(), end.getTime() - 86_400_000)).toISOString();
    const state = delay.resolvedAt ? "resolved" : "still open";
    markers.push({ kind: "period", start: day(delay.startedAt), finish: day(last), label: `Delay: ${delay.reasonName}, ${plural(delay.daysLost, "day")} lost, ${state}` });
  }
  for (const keyDate of keyDates) {
    if (!keyDate.targetDate) continue;
    const gap = keyDateGap(keyDate, finish, calendar);
    markers.push({ kind: "deadline", date: day(keyDate.targetDate), label: keyDateSentence(keyDate, finish, calendar), missed: gap !== null && gap > 0 });
  }
  return markers;
}

/** The icons before the row, most urgent first; the chart shows the first two. */
export function rowIndicators(activity: Activity, ctx: NoteContext): GanttIndicator[] {
  const out: GanttIndicator[] = [];
  const early = startedEarly(activity, ctx.byId);
  if (early.length > 0) out.push({ icon: "warning", tone: "danger", label: `Started before ${early.map((a) => a.name).join(" and ")} finished: work out of order` });
  const late = ctx.keyDates.filter((k) => (keyDateGap(k, ctx.finish, ctx.calendar) ?? 0) > 0);
  if (late.length > 0) out.push({ icon: "deadline", tone: "danger", label: late.map((k) => keyDateSentence(k, ctx.finish, ctx.calendar)).join(" ") });
  if (activity.delays.length > 0) {
    const lost = activity.delays.reduce((sum, d) => sum + d.daysLost, 0);
    out.push({ icon: "delay", tone: "warning", label: `${plural(activity.delays.length, "delay")}, ${plural(lost, "day")} lost` });
  }
  const driver = ctx.task?.driver;
  if (driver?.kind === "constraint" && driver.type !== "ASAP") {
    out.push({ icon: "pin", label: `Pinned: ${constraintWords(driver.type, shortDate(driver.date))}. Its links alone would not place it here.` });
  }
  if (activity.actualEndAt) out.push({ icon: "done", label: `Finished on ${shortDate(day(activity.actualEndAt))}` });
  else if (activity.actualStartAt) out.push({ icon: "started", label: `Work began on ${shortDate(day(activity.actualStartAt))}` });
  return out;
}
