import { startReason } from "@buildpanda/gantt";
import { formatDays, shortDate } from "@buildpanda/gantt/react";
import type { ScheduledActivity } from "@/api/programme-schedule";
import type { Activity } from "@/lib/project-types";
import { startedEarly } from "./schedule-row-notes";

const day = (iso: string) => iso.slice(0, 10);

export interface TaskStory {
  when: string;
  why: string;
  /** How much room the task has, in plain words, with the scheduling term for the tooltip. */
  slip: { tone: "critical" | "float" | "done"; text: string; term: string } | null;
  /** A pinned date is what holds the start, so removing the pin lets the links move it. */
  pinHolds: boolean;
  outOfOrder: string | null;
}

interface StoryContext {
  byId: Map<string, Activity>;
  task: ScheduledActivity | undefined;
}

function slipOf(activity: Activity, task: ScheduledActivity | undefined): TaskStory["slip"] {
  if (activity.actualEndAt || activity.percentComplete >= 100) return { tone: "done", text: "Finished.", term: "Complete" };
  if (!task) return null;
  if (task.critical) return { tone: "critical", text: "Drives the finish.", term: "On the critical path (no total float)" };
  return { tone: "float", text: `Can slip ${formatDays(task.totalFloat)}.`, term: `Total float (total slack): ${formatDays(task.totalFloat)}` };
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

/** Why a task sits where it does, in one short line: its dates, what placed its start, and its room to slip. */
export function taskStory(activity: Activity, { byId, task }: StoryContext): TaskStory {
  const start = day(activity.plannedStartAt);
  const finish = day(activity.isMilestone ? activity.plannedStartAt : activity.plannedEndAt);
  const when = activity.isMilestone ? `${shortDate(start)}, a milestone` : `${shortDate(start)} to ${shortDate(finish)}`;
  const name = (id: string) => byId.get(id)?.name;
  const why = task?.driver ? `${startReason(task.driver, name, shortDate)}${linkDate(task, byId)}` : "Not scheduled yet.";
  const early = startedEarly(activity, byId);
  return {
    when,
    why,
    slip: slipOf(activity, task),
    pinHolds: task?.driver?.kind === "constraint" && !activity.actualStartAt,
    outOfOrder: early.length > 0 ? `Started before ${early.map((a) => a.name).join(" and ")} finished.` : null,
  };
}
