import { generateId } from "../../lib/ids.ts";
import type { ActivityProgressRepository } from "./repository.ts";
import { percentFromReading, percentOfPlan } from "./rules.ts";
import type {
  ActivityProgressJobData,
  ProgressActivity,
  ProgressActivityRow,
  ProgressEvent,
  ProgressEventRow,
  ProgressMethod,
  ProgressReading,
  ProgressSettingsView,
  ProgressSource,
} from "./types.ts";

const num = (v: string | number | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));
const iso = (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v));

function toActivity(row: ProgressActivityRow): ProgressActivity {
  return {
    id: row.id,
    name: row.name,
    phaseName: row.phase_name,
    status: row.status,
    percentComplete: Number(row.percent_complete ?? 0),
    plannedQuantity: num(row.planned_quantity),
    quantityUnit: row.quantity_unit,
    plannedHours: num(row.planned_hours),
  };
}

export function toEvent(row: ProgressEventRow): ProgressEvent {
  return {
    id: row.id,
    activityId: row.activity_id,
    activityName: row.activity_name ?? null,
    source: row.source,
    percentBefore: Number(row.percent_before),
    percentAfter: Number(row.percent_after),
    quantityDone: num(row.quantity_done),
    logDate: row.log_date ? String(row.log_date).slice(0, 10) : null,
    evidence: row.evidence,
    actorName: row.actor_name,
    createdAt: iso(row.created_at),
  };
}

/** Keeps a person's own change to an activity's percentage on the same record as the automatic ones. */
export async function recordManualChange(
  repo: ActivityProgressRepository,
  change: { projectId: string; activityId: string; before: number; after: number; actorId: string | null },
): Promise<void> {
  const actorName = change.actorId ? (await repo.userName(change.actorId))?.name ?? null : null;
  await repo.insertEvent({
    id: generateId("apev"),
    project_id: change.projectId,
    activity_id: change.activityId,
    source: "manual",
    percent_before: change.before,
    percent_after: change.after,
    quantity_done: null,
    log_date: null,
    entry_id: null,
    evidence: null,
    actor_id: change.actorId,
    actor_name: actorName,
  });
}

export interface ActivityProgressDeps {
  /** Sets the percentage through the activities module, which owns status and stage progress. */
  applyPercent(projectId: string, activity: ProgressActivity, percent: number, logDate: string): Promise<void>;
  readEntry(entryText: string, logDate: string, activities: ProgressActivity[]): Promise<ProgressReading[]>;
}

interface ChangeContext {
  source: ProgressSource;
  logDate: string;
  entryId: string | null;
  evidence: string | null;
  quantityDone: number | null;
  actorId: string | null;
  actorName: string | null;
}

export function activityProgressService(repo: ActivityProgressRepository, deps: ActivityProgressDeps) {
  async function methodOf(projectId: string): Promise<ProgressMethod> {
    return (await repo.settings(projectId))?.method ?? "ai_log";
  }

  /** Applies a reading and keeps it on record; a quantity is recorded even when the % does not move. */
  async function apply(projectId: string, activity: ProgressActivity, after: number, ctx: ChangeContext): Promise<boolean> {
    const before = activity.percentComplete;
    const moves = Math.abs(after - before) >= 0.05;
    if (!moves && ctx.quantityDone === null) return false;
    if (moves) await deps.applyPercent(projectId, activity, after, ctx.logDate);
    await repo.insertEvent({
      id: generateId("apev"),
      project_id: projectId,
      activity_id: activity.id,
      source: ctx.source,
      percent_before: before,
      percent_after: moves ? after : before,
      quantity_done: ctx.quantityDone,
      log_date: ctx.logDate,
      entry_id: ctx.entryId,
      evidence: ctx.evidence,
      actor_id: ctx.actorId,
      actor_name: ctx.actorName,
    });
    if (moves) activity.percentComplete = after;
    return moves;
  }

  /** Reads one day's log into activity percentages by the project's chosen method. */
  async function fromLog(data: ActivityProgressJobData): Promise<{ changed: number }> {
    const method = await methodOf(data.projectId);
    const activities = (await repo.activities(data.projectId)).map(toActivity);
    const byId = new Map(activities.map((a) => [a.id, a]));
    let changed = 0;

    // Panda AI reads the entry for a stated % (ai_log) or for quantities put in place (both).
    if (data.entryId && method !== "hours" && !(await repo.entryRead(data.entryId))) {
      const entry = await repo.entry(data.projectId, data.entryId);
      if (entry?.body_text) {
        const readings = await deps.readEntry(entry.body_text, entry.log_date, activities);
        const quantities = await repo.quantityToDate(readings.map((r) => r.activityId));
        for (const reading of readings) {
          const activity = byId.get(reading.activityId);
          if (!activity) continue;
          const after = percentFromReading(reading, activity.plannedQuantity, quantities.get(activity.id) ?? 0, method === "ai_log");
          if (after === null) continue;
          const moved = await apply(data.projectId, activity, after, {
            source: "panda_ai",
            logDate: entry.log_date,
            entryId: entry.id,
            evidence: reading.evidence,
            quantityDone: reading.quantityDone,
            actorId: entry.author_id,
            actorName: entry.author_name,
          });
          if (moved) changed++;
        }
      }
    }

    // Hours or a quantity typed against one activity.
    if (data.activityId && method !== "ai_log") {
      const activity = byId.get(data.activityId);
      if (activity) {
        const after = method === "hours"
          ? percentOfPlan((await repo.hoursToDate([activity.id])).get(activity.id) ?? 0, activity.plannedHours)
          : percentOfPlan((await repo.quantityToDate([activity.id])).get(activity.id) ?? 0, activity.plannedQuantity);
        if (after !== null) {
          const moved = await apply(data.projectId, activity, after, {
            source: method, logDate: data.logDate, entryId: null, evidence: null, quantityDone: null, actorId: null, actorName: null,
          });
          if (moved) changed++;
        }
      }
    }
    return { changed };
  }

  return {
    fromLog,
    async view(projectId: string): Promise<ProgressSettingsView> {
      const [settings, events] = await Promise.all([repo.settings(projectId), repo.events(projectId, 20)]);
      return {
        method: settings?.method ?? "ai_log",
        updatedAt: settings ? iso(settings.updated_at) : null,
        updatedByName: settings?.updated_by_name ?? null,
        events: events.map(toEvent),
      };
    },
    async setMethod(projectId: string, method: ProgressMethod, userId: string): Promise<ProgressSettingsView> {
      await repo.saveSettings(projectId, method, userId);
      return this.view(projectId);
    },
    async history(projectId: string, activityId: string): Promise<ProgressEvent[]> {
      return (await repo.events(projectId, 50, activityId)).map(toEvent);
    },
  };
}

export type ActivityProgressService = ReturnType<typeof activityProgressService>;
