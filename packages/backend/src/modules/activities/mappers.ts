import { toIso, toIsoOrNull } from "../../lib/dates.ts";
import { countWorkingDays, type WorkingCalendar } from "../../lib/working-days.ts";
import type { Activity, ActivityDelay, ActivityDependency, ActivityRow, ActivityStatus } from "./types.ts";

const numOrNull = (v: string | number | null | undefined): number | null =>
  v === null || v === undefined || v === "" ? null : Number(v);

/**
 * Status follows the facts on site, it never lags behind them: an activity with
 * an actual finish is Completed (and 100%), one with an actual start is in
 * progress. Cancelled is a decision, so it is never overwritten.
 */
export function deriveStatus(
  current: ActivityStatus,
  actualStart: unknown,
  actualEnd: unknown,
): ActivityStatus {
  if (current === "Cancelled") return current;
  if (actualEnd) return "Completed";
  if (actualStart) return "InProgress";
  return current === "Completed" ? "Planned" : current;
}

export function buildActivity(
  row: ActivityRow,
  phaseName: string | null,
  delays: ActivityDelay[],
  calendar: WorkingCalendar,
): Activity {
  const hasOpenDelay = delays.some((d) => d.resolvedAt === null);
  return {
    id: row.id,
    projectId: row.project_id,
    buildingId: row.building_id,
    phaseId: row.phase_id,
    phaseName,
    name: row.name,
    activityType: row.activity_type,
    location: row.location,
    status: row.status,
    isSummary: row.activity_type === "Summary",
    isDelayed: hasOpenDelay,
    plannedStartAt: toIso(row.planned_start_at),
    plannedEndAt: toIso(row.planned_end_at),
    actualStartAt: toIsoOrNull(row.actual_start_at),
    actualEndAt: toIsoOrNull(row.actual_end_at),
    workerCountPlanned: row.worker_count_planned,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name ?? null,
    notes: row.notes,
    wbsCode: row.wbs_code,
    outlineLevel: row.outline_level,
    parentActivityId: row.parent_activity_id,
    predecessors:
      typeof row.predecessors === "string"
        ? (JSON.parse(row.predecessors) as ActivityDependency[])
        : (row.predecessors ?? []),
    constraintType: row.constraint_type ?? "ASAP",
    constraintDate: toIsoOrNull(row.constraint_date ?? null),
    schedulingMode: row.scheduling_mode ?? "auto",
    percentComplete: Number(row.percent_complete ?? 0),
    plannedQuantity: numOrNull(row.planned_quantity),
    quantityUnit: row.quantity_unit ?? null,
    plannedHours: numOrNull(row.planned_hours),
    durationDays: row.duration_days === null || row.duration_days === undefined ? null : Number(row.duration_days),
    baselineStartAt: toIsoOrNull(row.baseline_start_at),
    baselineEndAt: toIsoOrNull(row.baseline_end_at),
    isMilestone: Boolean(row.is_milestone),
    source: row.source,
    durationWorkingDays: countWorkingDays(row.planned_start_at, row.planned_end_at, calendar),
    delays,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
