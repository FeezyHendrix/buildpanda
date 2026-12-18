import { workingTime, type WorkingCalendar, type WorkingTime } from "@buildpanda/gantt";
import type { GanttRow } from "@buildpanda/gantt/react";
import type { ProgrammeSchedule } from "@/api/programme-schedule";
import type { Activity, KeyDate, Stage } from "@/lib/project-types";
import { placeKeyDates, rowIndicators, rowMarkers } from "./schedule-row-notes";
import { delaySummary } from "./schedule-utils";

const day = (iso: string) => iso.slice(0, 10);
const norm = (text: string) => text.trim().toLowerCase();
const NO_DATE = "1970-01-01";
const KEY_DATES_ROW = "keydates";
export const DEFAULT_CALENDAR: WorkingCalendar = { workingDays: [1, 2, 3, 4, 5, 6] };

/** Row ids that are not activities, so editing never reaches them. */
export const isActivityRow = (id: string) => !id.startsWith("stage:") && !id.startsWith("keydate:") && id !== KEY_DATES_ROW;

interface TimelinePhase {
  id: string;
  name: string;
}

/**
 * Where each activity sits in the outline. A phase that already has a summary
 * activity of the same name is that activity, so it is shown once: the
 * phase's other top-level work goes under it. Other phases get a row of their own.
 */
function outlineParents(activities: Activity[], phaseNames: Map<string, string>) {
  const ids = new Set(activities.map((a) => a.id));
  const isTop = (a: Activity) => !a.parentActivityId || !ids.has(a.parentActivityId);
  const phaseActivity = new Map<string, string>();
  for (const a of activities) {
    const phase = a.phaseId ? phaseNames.get(a.phaseId) : undefined;
    if (isTop(a) && phase && norm(phase) === norm(a.name) && !phaseActivity.has(a.phaseId!)) phaseActivity.set(a.phaseId!, a.id);
  }
  const phaseRows = new Set<string>();
  const parentOf = new Map<string, string | null>();
  for (const a of activities) {
    if (!isTop(a)) parentOf.set(a.id, a.parentActivityId!);
    else if (!a.phaseId || !phaseNames.has(a.phaseId)) parentOf.set(a.id, null);
    else if (phaseActivity.has(a.phaseId)) parentOf.set(a.id, phaseActivity.get(a.phaseId) === a.id ? null : phaseActivity.get(a.phaseId)!);
    else {
      phaseRows.add(a.phaseId);
      parentOf.set(a.id, `stage:${a.phaseId}`);
    }
  }
  return { parentOf, phaseRows, phaseActivity };
}

/** Phases with no summary activity of their own: a summary over their work, or their own dates when they have none. */
function stageRows(stages: Stage[], phases: TimelinePhase[], phaseRows: Set<string>, merged: Map<string, string>): GanttRow[] {
  const rows: GanttRow[] = [];
  for (const stage of stages) {
    if (merged.has(stage.id)) continue;
    const start = stage.startDate ? day(stage.startDate) : null;
    const finish = stage.endDate ? day(stage.endDate) : start;
    if (!phaseRows.has(stage.id) && (!start || !finish)) continue;
    rows.push({
      id: `stage:${stage.id}`, name: stage.name, kind: phaseRows.has(stage.id) ? "summary" : "task",
      start: start ?? NO_DATE, finish: finish ?? start ?? NO_DATE, duration: 0, progress: Math.round(stage.progressPercent), locked: true,
    });
  }
  for (const phase of phases) {
    if (!phaseRows.has(phase.id) || stages.some((s) => s.id === phase.id)) continue;
    rows.push({ id: `stage:${phase.id}`, name: phase.name, kind: "summary", start: NO_DATE, finish: NO_DATE, duration: 0, locked: true });
  }
  return rows;
}

/** A summary spans what is under it. It is never drawn as critical: its red tasks say which part is. */
function rollUpSummaries(rows: GanttRow[], time: WorkingTime): void {
  const children = new Map<string, GanttRow[]>();
  for (const row of rows) if (row.parentId) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row]);
  const span = (row: GanttRow): { start: string; finish: string } => {
    const kids = (children.get(row.id) ?? []).filter((k) => k.start !== NO_DATE);
    if (row.kind !== "summary" || kids.length === 0) return row;
    const spans = kids.map(span);
    row.start = spans.reduce((a, s) => (s.start < a ? s.start : a), spans[0]!.start);
    row.finish = spans.reduce((a, s) => (s.finish > a ? s.finish : a), spans[0]!.finish);
    row.critical = false;
    row.duration = time.count(row.start, row.finish);
    return row;
  };
  rows.forEach(span);
}

/** Key dates no activity delivers, at the end so adding one never renumbers the activities. */
function looseKeyDateRows(loose: KeyDate[]): GanttRow[] {
  const dated = loose.filter((k) => k.actualDate ?? k.targetDate);
  if (dated.length === 0) return [];
  const first = dated.map((k) => day((k.actualDate ?? k.targetDate)!)).reduce((a, b) => (a < b ? a : b));
  return [
    { id: KEY_DATES_ROW, name: "Key dates not linked to an activity", kind: "group", start: first, finish: first, duration: 0, locked: true },
    ...dated.map((k): GanttRow => {
      const date = day((k.actualDate ?? k.targetDate)!);
      return {
        id: `keydate:${k.id}`, parentId: KEY_DATES_ROW, name: k.label, kind: "milestone", tone: "muted", locked: true,
        start: date, finish: date, duration: 0, progress: k.status === "Met" ? 100 : 0,
        indicators: [{ icon: "deadline", label: `${k.isContractual ? "Contract date" : "Key date"}, ${k.status.toLowerCase()}. Not linked to an activity, so the programme cannot check it.` }],
      };
    }),
  ];
}

/**
 * The chart's rows, one per thing on the plan: phases over their activities,
 * each activity with its links, baseline, float and critical flag from the
 * schedule, its delays and key dates drawn on its own row, and its
 * indicators. Key dates no activity delivers come last.
 */
export function buildScheduleRows(
  activities: Activity[],
  schedule: ProgrammeSchedule | undefined,
  phases: TimelinePhase[],
  stages: Stage[],
  keyDates: KeyDate[],
) {
  const calendar = schedule?.calendar ?? DEFAULT_CALENDAR;
  const placed = new Map((schedule?.tasks ?? []).map((t) => [t.id, t]));
  const byId = new Map(activities.map((a) => [a.id, a]));
  const phaseNames = new Map([...stages.map((s) => [s.id, s.name] as const), ...phases.map((p) => [p.id, p.name] as const)]);
  const { parentOf, phaseRows, phaseActivity } = outlineParents(activities, phaseNames);
  const parents = new Set([...parentOf.values()].filter((id): id is string => Boolean(id && byId.has(id))));
  const { onActivity, loose } = placeKeyDates(keyDates, activities);

  const rows: GanttRow[] = stageRows(stages, phases, phaseRows, phaseActivity);
  for (const activity of activities) {
    const task = placed.get(activity.id);
    const summary = parents.has(activity.id);
    const start = day(activity.plannedStartAt);
    const finish = day(activity.isMilestone ? activity.plannedStartAt : activity.plannedEndAt);
    const ctx = { byId, task, keyDates: onActivity.get(activity.id) ?? [], finish, calendar };
    rows.push({
      id: activity.id,
      parentId: parentOf.get(activity.id) ?? null,
      name: activity.name,
      kind: summary ? "summary" : activity.isMilestone ? "milestone" : "task",
      start,
      finish,
      duration: activity.isMilestone ? 0 : activity.durationWorkingDays,
      progress: Math.round(activity.percentComplete),
      fixedStart: Boolean(activity.actualStartAt),
      critical: !summary && (task?.critical ?? false),
      totalFloat: task && !summary ? task.totalFloat : null,
      lateFinish: task?.lateFinish ?? null,
      baselineStart: activity.baselineStartAt ? day(activity.baselineStartAt) : null,
      baselineFinish: activity.baselineEndAt ? day(activity.baselineEndAt) : null,
      links: activity.predecessors.filter((p) => byId.has(p.activityId)).map((p) => ({ predecessorId: p.activityId, type: p.type, lag: p.lagDays })),
      markers: rowMarkers(activity, ctx),
      indicators: rowIndicators(activity, ctx),
      resources: activity.assigneeName,
    });
  }
  rows.push(...looseKeyDateRows(loose));
  rollUpSummaries(rows, workingTime(calendar));

  const shown = rows.filter((r) => r.start !== NO_DATE);
  return {
    rows: shown,
    delays: delaySummary(activities),
    // Counted from the rows themselves, so the badge and the red bars always agree.
    criticalCount: shown.filter((r) => r.critical).length,
    keyDatesOnActivities: onActivity,
  };
}
