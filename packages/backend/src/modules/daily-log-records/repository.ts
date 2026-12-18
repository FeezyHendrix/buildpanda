import type { Knex } from "knex";
import type { EscalationRow, EscalationStatus, VisitorRow } from "./types.ts";

/** An escalation counts while its entry and its day stand; a voided record takes its escalations with it. */
function liveEntries(db: Knex, query: Knex.QueryBuilder): Knex.QueryBuilder {
  return query
    .join("daily_log_entries as en", "en.id", "x.entry_id")
    .join("daily_logs as d", function () {
      this.on("d.project_id", "en.project_id").andOn("d.building_id", "en.building_id").andOn("d.log_date", "en.log_date");
    })
    .whereNull("d.voided_at")
    .whereNotExists(db("daily_log_entry_voids as v").whereRaw("v.entry_id = x.entry_id"));
}

export function dailyLogRecordsRepository(db: Knex) {
  const escalations = () =>
    db("daily_log_escalations as x")
      .leftJoin("user as t", "t.id", "x.escalated_to_id")
      .select<EscalationRow[]>("x.*", "t.name as escalated_to_name");

  return {
    async projectName(projectId: string): Promise<string> {
      const row = await db("projects").where({ id: projectId }).first<{ name: string } | undefined>("name");
      return row?.name ?? "the project";
    },

    async insert(visitors: VisitorRow[], rows: EscalationRow[]): Promise<void> {
      await db.transaction(async (trx) => {
        if (visitors.length > 0) await trx("daily_log_visitors").insert(visitors);
        if (rows.length > 0) await trx("daily_log_escalations").insert(rows);
      });
    },

    visitorsForEntries(entryIds: string[]): Promise<VisitorRow[]> {
      if (entryIds.length === 0) return Promise.resolve([]);
      return db<VisitorRow>("daily_log_visitors").whereIn("entry_id", entryIds).orderBy("created_at", "asc");
    },

    escalationsForEntries(entryIds: string[]): Promise<EscalationRow[]> {
      if (entryIds.length === 0) return Promise.resolve([]);
      return escalations().whereIn("x.entry_id", entryIds).orderBy("x.created_at", "asc");
    },

    listEscalations(projectId: string, status?: EscalationStatus): Promise<EscalationRow[]> {
      return liveEntries(db, escalations())
        .where("x.project_id", projectId)
        .modify((q) => { if (status) q.where("x.status", status); })
        .orderBy([{ column: "x.status", order: "asc" }, { column: "x.created_at", order: "desc" }])
        .limit(200);
    },

    /** Visitors on live entries from a date on, with the day they came. */
    visitorsSince: (projectId: string, fromDate: string): Promise<Array<VisitorRow & { log_date: string }>> =>
      liveEntries(db, db("daily_log_visitors as x"))
        .where("x.project_id", projectId)
        .where("en.log_date", ">=", fromDate)
        .orderBy("en.log_date", "desc")
        .limit(200)
        .select("x.*", db.raw("en.log_date::text as log_date")),

    async findEscalation(projectId: string, id: string): Promise<EscalationRow | undefined> {
      return liveEntries(db, escalations()).where({ "x.project_id": projectId, "x.id": id }).first();
    },

    async resolve(id: string, patch: Pick<EscalationRow, "resolution" | "resolved_by_id" | "resolved_by_name">): Promise<boolean> {
      const updated = await db("daily_log_escalations")
        .where({ id, status: "open" })
        .update({ ...patch, status: "resolved", resolved_at: db.fn.now() });
      return updated > 0;
    },
  };
}

export type DailyLogRecordsRepository = ReturnType<typeof dailyLogRecordsRepository>;
