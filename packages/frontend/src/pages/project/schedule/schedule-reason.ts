import { constraintWords, linkWords, startReason, type WorkingCalendar } from "@buildpanda/gantt";
import { formatDays, shortDate } from "@buildpanda/gantt/react";
import type { ScheduledActivity } from "@/api/programme-schedule";
import type { Activity, KeyDate } from "@/lib/project-types";
import { keyDateSentence, startedEarly } from "./schedule-row-notes";
import { workingDaysBetween } from "./schedule-engine";

const day = (iso: string) => iso.slice(0, 10);
const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export interface TaskStory {
  when: string;
  why: string;
  /** How much room the task has, in plain words, with the scheduling term for the tooltip. */
  slip: { tone: "critical" | "float" | "done"; text: string; term: string } | null;
  pin: string | null;
  waitsFor: string[];
  holdsUp: string[];
  keyDates: string[];
  delays: string[];
  outOfOrder: string | null;
  baseline: string | null;
}

interface StoryContext {
  byId: Map<string, Activity>;
  task: ScheduledActivity | undefined;
  keyDates: KeyDate[];
  calendar: WorkingCalendar;
}

function slipOf(activity: Activity, task: ScheduledActivity | undefined): TaskStory["slip"] {
  if (activity.actualEndAt || activity.percentComplete >= 100) return { tone: "done", text: "Finished, so it can no longer move the finish.", term: "Complete" };
  if (!task) return null;
  if (task.critical) return { tone: "critical", text: "Drives the finish: any slip here moves the project finish.", term: "On the critical path (no total float)" };
  return { tone: "float", text: `Room to slip: ${formatDays(task.totalFloat)} before the project finish moves.`, term: `Total float (total slack): ${formatDays(task.totalFloat)}` };
}

/** The extra sentence for a start set by a link: when the task it follows starts or finishes. */
function linkDate(task: ScheduledActivity | undefined, byId: Map<string, Activity>): string {
  const driver = task?.driver;
  if (driver?.kind !== "link") return "";
  const before = byId.get(driver.predecessorId);
  if (!before) return "";
  const atFinish = driver.type === "FS" || driver.type === "FF";
  const date = day(atFinish ? before.plannedEndAt : before.plannedStartAt);
  return ` ${before.name} ${atFinish ? "finishes" : "starts"} on ${shortDate(date)}.`;
}

function baselineOf(activity: Activity, calendar: WorkingCalendar): string | null {
  if (!activity.baselineStartAt || !activity.baselineEndAt) return null;
  const was = `${shortDate(day(activity.baselineStartAt))} to ${shortDate(day(activity.baselineEndAt))}`;
  const moved = workingDaysBetween(calendar, day(activity.baselineEndAt), day(activity.plannedEndAt));
  if (moved === 0) return `First planned for ${was}, and still finishes on time.`;
  return `First planned for ${was}. It now finishes ${formatDays(Math.abs(moved))} ${moved > 0 ? "later" : "earlier"}.`;
}

/**
 * Everything a person needs to see why a task sits where it does, as short
 * sentences: its dates, what placed its start, how much room it has, what
 * it waits for and what waits for it, its key dates, delays and baseline.
 */
export function taskStory(activity: Activity, { byId, task, keyDates, calendar }: StoryContext): TaskStory {
  const start = day(activity.plannedStartAt);
  const finish = day(activity.isMilestone ? activity.plannedStartAt : activity.plannedEndAt);
  const when = activity.isMilestone
    ? `${shortDate(start)}, a milestone`
    : `${shortDate(start)} to ${shortDate(finish)}, ${formatDays(activity.durationWorkingDays)} of work`;
  const name = (id: string) => byId.get(id)?.name;
  const why = task?.driver ? `${startReason(task.driver, name, shortDate)}${linkDate(task, byId)}` : "Not scheduled yet.";
  const type = activity.constraintType ?? "ASAP";
  const holding = task?.driver?.kind === "constraint";
  const pin = type !== "ASAP" && activity.constraintDate && !activity.actualStartAt
    ? `Pinned: ${constraintWords(type, shortDate(day(activity.constraintDate)))}. ${holding ? "Its links cannot pull it earlier while the pin is on." : "The pin is not holding it: its links already place it later."}`
    : null;
  const successors = [...byId.values()].flatMap((other) =>
    other.predecessors.filter((p) => p.activityId === activity.id).map((p) => `${other.name} ${linkWords({ type: p.type, lag: p.lagDays }, "this")}.`),
  );
  const early = startedEarly(activity, byId);
  return {
    when,
    why,
    slip: slipOf(activity, task),
    pin,
    waitsFor: activity.predecessors.flatMap((p) => {
      const before = byId.get(p.activityId);
      return before ? [`${capital(linkWords({ type: p.type, lag: p.lagDays }, before.name))}.`] : [];
    }),
    holdsUp: successors,
    keyDates: keyDates.map((k) => keyDateSentence(k, finish, calendar)),
    delays: activity.delays.map((d) => `${d.reasonName}: ${formatDays(d.daysLost)} lost, ${d.resolvedAt ? "resolved" : "still open"}.`),
    outOfOrder: early.length > 0 ? `Work began on ${shortDate(day(activity.actualStartAt!))}, before ${early.map((a) => a.name).join(" and ")} finished.` : null,
    baseline: baselineOf(activity, calendar),
  };
}
