import { workingTime, type WorkingTime } from "@buildpanda/gantt";
import type { GanttRow } from "@buildpanda/gantt/react";
import type { ProgrammeSchedule } from "@/api/programme-schedule";
import type { Activity, KeyDate, Stage } from "@/lib/project-types";
import { delayBarEnd, delaySummary } from "./schedule-utils";

const day = (iso: string) => iso.slice(0, 10);
const NO_DATE = "1970-01-01";

/** Row ids that are not activities, so editing never reaches them. */
export const isActivityRow = (id: string) => !id.startsWith("stage:") && !id.startsWith("delay:") && !id.startsWith("keydate:");

interface TimelinePhase {
  id: string;
  name: string;
}

/** A stage with work under it becomes a summary over that work; its own dates are shown only when it has none. */
function stageRows(stages: Stage[], phases: TimelinePhase[], usedPhaseIds: Set<string>): GanttRow[] {
  const rows: GanttRow[] = [];
  for (const stage of stages) {
    const start = stage.startDate ? day(stage.startDate) : null;
    const finish = stage.endDate ? day(stage.endDate) : start;
    if (!usedPhaseIds.has(stage.id) && (!start || !finish)) continue;
    rows.push({
      id: `stage:${stage.id}`,
      name: stage.name,
      kind: usedPhaseIds.has(stage.id) ? "summary" : "task",
      start: start ?? NO_DATE,
      finish: finish ?? start ?? NO_DATE,
      duration: 0,
      progress: Math.round(stage.progressPercent),
      locked: true,
    });
  }
  for (const phase of phases) {
    if (!usedPhaseIds.has(phase.id) || stages.some((s) => s.id === phase.id)) continue;
    rows.push({ id: `stage:${phase.id}`, name: phase.name, kind: "summary", start: NO_DATE, finish: NO_DATE, duration: 0, locked: true });
  }
  return rows;
}

/** A summary spans what is under it: the chart draws the bracket from its children's dates. */
function rollUpSummaries(rows: GanttRow[], time: WorkingTime): void {
  const children = new Map<string, GanttRow[]>();
  for (const row of rows) if (row.parentId) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row]);
  const span = (row: GanttRow): { start: string; finish: string } => {
    const kids = (children.get(row.id) ?? []).filter((k) => !k.id.startsWith("delay:"));
    if (row.kind !== "summary" || kids.length === 0) return row;
    const spans = kids.map(span);
    row.start = spans.reduce((a, s) => (s.start < a ? s.start : a), spans[0]!.start);
    row.finish = spans.reduce((a, s) => (s.finish > a ? s.finish : a), spans[0]!.finish);
    row.critical = kids.some((k) => k.critical);
    row.duration = time.count(row.start, row.finish);
    return row;
  };
  rows.forEach(span);
}

/**
 * The chart's rows: stages over their activities, each activity with its
 * links, baseline and (from the schedule) float and critical flag, delays as
 * pale rows after the activity they held up, and key dates as milestones.
 */
export function buildScheduleRows(
  activities: Activity[],
  schedule: ProgrammeSchedule | undefined,
  phases: TimelinePhase[],
  stages: Stage[],
  keyDates: KeyDate[],
) {
  const placed = new Map((schedule?.tasks ?? []).map((t) => [t.id, t]));
  const ids = new Set(activities.map((a) => a.id));
  const parents = new Set(activities.flatMap((a) => (a.parentActivityId && ids.has(a.parentActivityId) ? [a.parentActivityId] : [])));
  const knownPhases = new Set([...stages.map((s) => s.id), ...phases.map((p) => p.id)]);
  const usedPhaseIds = new Set(activities.flatMap((a) => (a.phaseId && knownPhases.has(a.phaseId) && !a.parentActivityId ? [a.phaseId] : [])));

  const rows: GanttRow[] = stageRows(stages, phases, usedPhaseIds);
  for (const activity of activities) {
    const at = placed.get(activity.id);
    const parentId = activity.parentActivityId && ids.has(activity.parentActivityId)
      ? activity.parentActivityId
      : activity.phaseId && usedPhaseIds.has(activity.phaseId) ? `stage:${activity.phaseId}` : null;
    rows.push({
      id: activity.id,
      parentId,
      name: activity.name,
      kind: parents.has(activity.id) ? "summary" : activity.isMilestone ? "milestone" : "task",
      start: day(activity.plannedStartAt),
      finish: day(activity.isMilestone ? activity.plannedStartAt : activity.plannedEndAt),
      duration: activity.isMilestone ? 0 : activity.durationWorkingDays,
      progress: Math.round(activity.percentComplete),
      fixedStart: Boolean(activity.actualStartAt),
      critical: at?.critical ?? false,
      totalFloat: at && !parents.has(activity.id) ? at.totalFloat : null,
      lateFinish: at?.lateFinish ?? null,
      baselineStart: activity.baselineStartAt ? day(activity.baselineStartAt) : null,
      baselineFinish: activity.baselineEndAt ? day(activity.baselineEndAt) : null,
      links: activity.predecessors
        .filter((p) => ids.has(p.activityId))
        .map((p) => ({ predecessorId: p.activityId, type: p.type, lag: p.lagDays })),
    });
    for (const delay of activity.delays) {
      const end = delayBarEnd(delay);
      if (!end) continue;
      rows.push({
        id: `delay:${activity.id}:${delay.id}`,
        parentId,
        name: `Delay: ${delay.reasonName} (${delay.daysLost} d)`,
        kind: "task",
        tone: "muted",
        locked: true,
        start: day(delay.startedAt),
        // delayBarEnd is the day after the stop; the chart's finish is the last day of it.
        finish: day(new Date(Math.max(new Date(delay.startedAt).getTime(), end.getTime() - 86_400_000)).toISOString()),
        duration: Math.max(1, delay.daysLost),
        progress: delay.resolvedAt ? 100 : 0,
      });
    }
  }
  for (const keyDate of keyDates) {
    const date = keyDate.actualDate ?? keyDate.targetDate;
    if (!date) continue;
    rows.push({ id: `keydate:${keyDate.id}`, name: `${keyDate.label} (${keyDate.status})`, kind: "milestone", start: day(date), finish: day(date), duration: 0, locked: true });
  }
  rollUpSummaries(rows, workingTime(schedule?.calendar ?? { workingDays: [1, 2, 3, 4, 5, 6] }));

  return {
    rows: rows.filter((r) => r.start !== NO_DATE),
    delays: delaySummary(activities),
    criticalCount: activities.filter((a) => !parents.has(a.id) && placed.get(a.id)?.critical).length,
  };
}
