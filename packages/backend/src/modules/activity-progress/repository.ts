import type { Knex } from "knex";
import type { ProgressActivityRow, ProgressEntry, ProgressEventRow, ProgressMethod } from "./types.ts";

function sums(rows: { activity_id: string; total: string | number | null }[]): Map<string, number> {
  return new Map(rows.map((r) => [r.activity_id, Number(r.total ?? 0)]));
}

export function activityProgressRepository(db: Knex) {
  return {
    settings: (projectId: string) =>
      db("activity_progress_settings as s")
        .leftJoin("user as u", "u.id", "s.updated_by_id")
        .where("s.project_id", projectId)
        .first<{ method: ProgressMethod; updated_at: Date | string; updated_by_name: string | null } | undefined>("s.method", "s.updated_at", "u.name as updated_by_name"),

    saveSettings: (projectId: string, method: ProgressMethod, userId: string) =>
      db("activity_progress_settings")
        .insert({ project_id: projectId, method, updated_by_id: userId, updated_at: db.fn.now() })
        .onConflict("project_id")
        .merge(["method", "updated_by_id", "updated_at"]),

    /** Activities progress can be read for: not summaries, not cancelled. */
    activities: (projectId: string) =>
      db<ProgressActivityRow>("activities as a")
        .leftJoin("project_phases as p", "p.id", "a.phase_id")
        .where("a.project_id", projectId)
        .whereNot("a.status", "Cancelled")
        .whereNot("a.activity_type", "Summary")
        .orderBy("a.planned_start_at")
        .select<ProgressActivityRow[]>(
          "a.id", "a.name", "p.name as phase_name", "a.status", "a.percent_complete",
          "a.planned_quantity", "a.quantity_unit", "a.planned_hours",
        ),

    entry: (projectId: string, entryId: string) =>
      db("daily_log_entries")
        .where({ id: entryId, project_id: projectId })
        .first<ProgressEntry | undefined>("id", "project_id", db.raw("log_date::text as log_date"), "body_text", "author_id", "author_name"),

    async hoursToDate(activityIds: string[]): Promise<Map<string, number>> {
      if (activityIds.length === 0) return new Map();
      const rows = (await db("daily_log_activities").whereIn("activity_id", activityIds).groupBy("activity_id").select("activity_id").sum({ total: "hours_logged" })) as unknown as { activity_id: string; total: string | null }[];
      return sums(rows);
    },

    /** Quantity typed against the activity in the logs, plus quantities Panda AI read from entries. */
    async quantityToDate(activityIds: string[]): Promise<Map<string, number>> {
      if (activityIds.length === 0) return new Map();
      type Sum = { activity_id: string; total: string | null };
      const [logged, read] = await Promise.all([
        db("daily_log_activities").whereIn("activity_id", activityIds).groupBy("activity_id").select("activity_id").sum({ total: "quantity_done" }) as unknown as Promise<Sum[]>,
        db("activity_progress_events").whereIn("activity_id", activityIds).where("source", "panda_ai").groupBy("activity_id").select("activity_id").sum({ total: "quantity_done" }) as unknown as Promise<Sum[]>,
      ]);
      const total = sums(logged);
      for (const [id, n] of sums(read)) total.set(id, (total.get(id) ?? 0) + n);
      return total;
    },

    /** Whether this entry was already read, so a retried job never counts a quantity twice. */
    async entryRead(entryId: string): Promise<boolean> {
      return Boolean(await db("activity_progress_events").where({ entry_id: entryId }).first("id"));
    },

    insertEvent: (row: Omit<ProgressEventRow, "created_at" | "activity_name">) => db("activity_progress_events").insert(row),

    events: (projectId: string, limit: number, activityId?: string) =>
      db("activity_progress_events as e")
        .join("activities as a", "a.id", "e.activity_id")
        .where("e.project_id", projectId)
        .modify((q) => { if (activityId) q.where("e.activity_id", activityId); })
        .orderBy("e.created_at", "desc")
        .limit(limit)
        .select<ProgressEventRow[]>("e.*", db.raw("e.log_date::text as log_date"), "a.name as activity_name"),

    userName: (userId: string) => db("user").where({ id: userId }).first<{ name: string | null } | undefined>("name"),
  };
}

export type ActivityProgressRepository = ReturnType<typeof activityProgressRepository>;
