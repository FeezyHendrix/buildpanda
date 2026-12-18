import { workingTime } from "./calendar.ts";
import { schedule } from "./schedule.ts";
import type { IsoDate, ScheduleInput, ScheduleResult, ScheduleTask } from "./types.ts";

/** A change a person is about to make: a new start (the task keeps its length) or a new finish. */
export interface ScheduleChange {
  id: string;
  start?: IsoDate;
  finish?: IsoDate;
}

export interface Ripple {
  /** Every task whose dates the change would move, the changed task included. */
  moved: Map<string, { start: IsoDate; finish: IsoDate }>;
  /** Working days the project finish would move: positive is later. */
  finishDelta: number;
  projectFinish: IsoDate;
}

/** The task as it would be saved: a typed or dragged start pins it there (start no earlier than). */
function changed(task: ScheduleTask, change: ScheduleChange, before: ScheduleResult, input: ScheduleInput): ScheduleTask {
  const time = workingTime(input.calendar);
  const was = before.tasks.find((t) => t.id === task.id);
  if (!was) return task;
  if (change.start) {
    if (task.manual) {
      const shift = time.index(change.start) - time.index(was.start);
      return { ...task, manual: { start: change.start, finish: time.date(time.index(task.manual.finish) + shift) } };
    }
    return { ...task, constraint: task.constraint?.type === "MSO" ? { type: "MSO", date: change.start } : { type: "SNET", date: change.start } };
  }
  if (change.finish) {
    const duration = Math.max(1, time.count(was.start, change.finish));
    return task.manual ? { ...task, duration, manual: { start: task.manual.start, finish: change.finish } } : { ...task, duration };
  }
  return task;
}

/**
 * What a change would do to the rest of the programme before it is saved: the
 * tasks it would push or pull, and how far the project finish would move.
 * Schedules twice, so it is meant for a drag preview, not a loop over every task.
 */
export function rippleOf(input: ScheduleInput, change: ScheduleChange, before: ScheduleResult = schedule(input)): Ripple {
  const after = schedule({ ...input, tasks: input.tasks.map((t) => (t.id === change.id ? changed(t, change, before, input) : t)) });
  const was = new Map(before.tasks.map((t) => [t.id, t]));
  const moved = new Map<string, { start: IsoDate; finish: IsoDate }>();
  for (const task of after.tasks) {
    const old = was.get(task.id);
    if (!old || old.start !== task.start || old.finish !== task.finish) moved.set(task.id, { start: task.start, finish: task.finish });
  }
  const time = workingTime(input.calendar);
  return { moved, finishDelta: time.index(after.projectFinish) - time.index(before.projectFinish), projectFinish: after.projectFinish };
}
