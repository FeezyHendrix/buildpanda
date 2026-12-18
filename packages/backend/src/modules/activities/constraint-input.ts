import { workingTime } from "@buildpanda/gantt";
import { BadRequestError } from "../../lib/errors.ts";
import { isoDate, type WorkingCalendar } from "../../lib/working-days.ts";
import { predecessorsOf } from "./cascade.ts";
import type { ActivityUpdatePatch } from "./repository.ts";
import type { ActivityRow, ConstraintType, CreateActivityInput, UpdateActivityInput } from "./types.ts";

type ConstraintColumns = Pick<ActivityUpdatePatch, "constraint_type" | "constraint_date" | "scheduling_mode">;

function checked(type: ConstraintType, date: string | null | undefined): { constraint_type: ConstraintType; constraint_date: string | null } {
  if (type === "ASAP") return { constraint_type: "ASAP", constraint_date: null };
  if (!date) throw new BadRequestError("This constraint needs a date.");
  return { constraint_type: type, constraint_date: date };
}

/**
 * A new activity with links is placed by them (as soon as possible). One without
 * links keeps the start it was given, as a typed start does in Microsoft Project.
 */
export function constraintForCreate(input: CreateActivityInput): ConstraintColumns {
  const type = input.constraintType ?? ((input.predecessors?.length ?? 0) > 0 ? "ASAP" : "SNET");
  return { ...checked(type, input.constraintDate ?? input.plannedStartAt), scheduling_mode: input.schedulingMode ?? "auto" };
}

/**
 * Moving or typing a start pins it there (start no earlier than), unless the
 * request says which constraint it wants. A "must start on" pin moves with it.
 */
export function constraintForUpdate(existing: ActivityRow, input: UpdateActivityInput): ConstraintColumns {
  const out: ConstraintColumns = {};
  if (input.schedulingMode !== undefined) out.scheduling_mode = input.schedulingMode;
  if (input.constraintType !== undefined) {
    const fallback = input.plannedStartAt ?? (existing.constraint_date ? new Date(existing.constraint_date).toISOString() : new Date(existing.planned_start_at).toISOString());
    return { ...out, ...checked(input.constraintType, input.constraintDate !== undefined ? input.constraintDate : fallback) };
  }
  if (input.constraintDate !== undefined && (existing.constraint_type ?? "ASAP") !== "ASAP") {
    return { ...out, ...checked(existing.constraint_type ?? "ASAP", input.constraintDate) };
  }
  const startMoved = input.plannedStartAt !== undefined && isoDate(input.plannedStartAt) !== isoDate(existing.planned_start_at);
  if (startMoved && !existing.actual_start_at && (existing.scheduling_mode ?? "auto") === "auto") {
    return { ...out, ...checked(existing.constraint_type === "MSO" ? "MSO" : "SNET", input.plannedStartAt) };
  }
  return out;
}

/** The planned finish for a duration in working days, counted on the project's calendar from the start. */
export function finishForDuration(start: string, days: number, calendar: WorkingCalendar): string {
  const time = workingTime(calendar);
  const first = time.index(isoDate(start));
  return `${time.date(first + Math.max(0, days - 1))}T00:00:00.000Z`;
}

const sameDay = (a: Date | string | null | undefined, b: Date | string | null | undefined) =>
  (a ? isoDate(a) : null) === (b ? isoDate(b) : null);
const linksKey = (deps: { activityId: string; type: string; lagDays: number }[]) =>
  deps.map((d) => `${d.activityId}:${d.type}:${d.lagDays}`).sort().join("|");

/**
 * True when an edit changes something that places activities: dates, links,
 * constraint, mode, actuals, outline or status. A form saves every field, so
 * only a real change counts; editing the notes does not reschedule.
 */
export function touchesSchedule(existing: ActivityRow, input: UpdateActivityInput): boolean {
  const changed = <T>(value: T | undefined, same: (v: T) => boolean) => value !== undefined && !same(value);
  return (
    changed(input.plannedStartAt, (v) => sameDay(v, existing.planned_start_at)) ||
    changed(input.plannedEndAt, (v) => sameDay(v, existing.planned_end_at)) ||
    changed(input.actualStartAt, (v) => sameDay(v, existing.actual_start_at)) ||
    changed(input.actualEndAt, (v) => sameDay(v, existing.actual_end_at)) ||
    changed(input.predecessors, (v) => linksKey(v) === linksKey(predecessorsOf(existing))) ||
    changed(input.constraintType, (v) => v === (existing.constraint_type ?? "ASAP")) ||
    changed(input.constraintDate, (v) => sameDay(v, existing.constraint_date)) ||
    changed(input.schedulingMode, (v) => v === (existing.scheduling_mode ?? "auto")) ||
    changed(input.parentActivityId, (v) => v === existing.parent_activity_id) ||
    changed(input.isMilestone, (v) => v === existing.is_milestone) ||
    changed(input.status, (v) => v === existing.status)
  );
}
