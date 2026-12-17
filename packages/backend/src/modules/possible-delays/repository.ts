import type { Knex } from "knex";
import type { DelayActivity, DelayEntry, DelayReasonOption, PossibleDelayRow, PossibleDelayStatus } from "./types.ts";

export function possibleDelaysRepository(db: Knex) {
  const withNames = () =>
    db("possible_delays as x")
      .join("activities as a", "a.id", "x.activity_id")
      .join("daily_log_entries as en", "en.id", "x.entry_id")
      .leftJoin("delay_reasons as r", "r.code", "x.reason_code")
      // a voided entry takes its readings with it
      .whereNotExists(db("daily_log_entry_voids as v").whereRaw("v.entry_id = x.entry_id"))
      .select<PossibleDelayRow[]>("x.*", "a.name as activity_name", "en.author_name", "r.name as reason_name");

  return {
    /** Work that can still be held up: not summaries, not cancelled, not finished. */
    activities: (projectId: string): Promise<DelayActivity[]> =>
      db("activities as a")
        .leftJoin("project_phases as p", "p.id", "a.phase_id")
        .where("a.project_id", projectId)
        .whereNotIn("a.status", ["Cancelled", "Completed"])
        .whereNot("a.activity_type", "Summary")
        .orderBy("a.planned_start_at")
        .select<DelayActivity[]>("a.id", "a.name", "p.name as phaseName"),

    reasons: (): Promise<DelayReasonOption[]> => db("delay_reasons").select<DelayReasonOption[]>("code", "name", "category"),

    entry: (projectId: string, entryId: string) =>
      db("daily_log_entries")
        .where({ id: entryId, project_id: projectId })
        .first<DelayEntry | undefined>("id", "project_id", db.raw("log_date::text as log_date"), "body_text", "author_name"),

    /** Inserts the new readings; a retried job finds its earlier ones and adds nothing. */
    async insert(rows: PossibleDelayRow[]): Promise<PossibleDelayRow[]> {
      if (rows.length === 0) return [];
      return db("possible_delays").insert(rows).onConflict(["entry_id", "activity_id"]).ignore().returning<PossibleDelayRow[]>("*");
    },

    list: (projectId: string, status?: PossibleDelayStatus): Promise<PossibleDelayRow[]> =>
      withNames()
        .where("x.project_id", projectId)
        .modify((q) => { if (status) q.where("x.status", status); })
        .orderBy("x.created_at", "desc")
        .limit(200),

    find: (projectId: string, id: string): Promise<PossibleDelayRow | undefined> => withNames().where({ "x.project_id": projectId, "x.id": id }).first(),

    setDelay: (id: string, delayId: string) => db("possible_delays").where({ id }).update({ delay_id: delayId }),

    /** Undoes a claim when raising the delay failed, so the manager can try again. */
    reopen: (id: string) =>
      db("possible_delays").where({ id }).update({ status: "pending", decided_by_id: null, decided_by_name: null, decided_at: null }),

    async decide(id: string, patch: Pick<PossibleDelayRow, "status" | "delay_id" | "decided_by_id" | "decided_by_name">): Promise<boolean> {
      return (await db("possible_delays").where({ id, status: "pending" }).update({ ...patch, decided_at: db.fn.now() })) > 0;
    },
  };
}

export type PossibleDelaysRepository = ReturnType<typeof possibleDelaysRepository>;
