import type { Knex } from "knex";
import type { DeliveryRow, ScheduleProject, ScheduleRow } from "./types.ts";

const json = (value: unknown) => JSON.stringify(value);

export function reportScheduleRepository(db: Knex) {
  return {
    project: (projectId: string) =>
      db<ScheduleProject>("projects").where({ id: projectId }).first("id", "name", "owner_id", "organization_id"),

    byProject: (projectId: string) =>
      db<ScheduleRow>("daily_log_report_schedules as s")
        .leftJoin("user as u", "u.id", "s.updated_by_id")
        .where("s.project_id", projectId)
        .first<ScheduleRow | undefined>("s.*", "u.name as updated_by_name"),

    async upsert(row: Omit<ScheduleRow, "created_at" | "last_sent_for" | "last_sent_at" | "updated_by_name">): Promise<void> {
      await db("daily_log_report_schedules")
        .insert({
          ...row,
          send_weekdays: json(row.send_weekdays),
          site_weekdays: json(row.site_weekdays),
          contributor_user_ids: json(row.contributor_user_ids),
          recipient_user_ids: json(row.recipient_user_ids),
          external_emails: json(row.external_emails),
        })
        .onConflict("project_id")
        .merge([
          "frequency", "send_weekdays", "site_weekdays", "send_hour", "contributor_user_ids",
          "recipient_user_ids", "external_emails", "starts_on", "updated_by_id", "updated_at",
        ]);
    },

    /** Workspace members of the project's company, the owner, and active participants with an account. */
    async people(projectId: string, organizationId: string | null, ownerId: string | null) {
      const members = organizationId
        ? db("member as m").join("user as u", "u.id", "m.userId").where("m.organizationId", organizationId)
            .select("u.id", "u.name", "u.email", db.raw("true as in_workspace"), db.raw("false as on_project"))
        : null;
      const participants = db("project_participants as p").join("user as u", "u.id", "p.user_id")
        .where("p.project_id", projectId).where("p.status", "active")
        .select("u.id", "u.name", "u.email", db.raw("false as in_workspace"), db.raw("true as on_project"));
      const owner = ownerId
        ? db("user").where("id", ownerId).select("id", "name", "email", db.raw("false as in_workspace"), db.raw("true as on_project"))
        : null;
      const [first, ...rest] = [participants, ...(members ? [members] : []), ...(owner ? [owner] : [])];
      const query = rest.length > 0 ? first!.unionAll(rest) : first!;
      return query as unknown as Promise<{ id: string; name: string | null; email: string; in_workspace: boolean; on_project: boolean }[]>;
    },

    /** Schedules that may send: switched on, on a project that still exists. */
    activeSchedules: () =>
      db<ScheduleRow>("daily_log_report_schedules").whereNot("frequency", "off").select("*"),

    /**
     * Claims a window before sending, so two workers never send the same report.
     * Returns false when another run already claimed it.
     */
    async claim(scheduleId: string, windowTo: string): Promise<boolean> {
      const claimed = await db("daily_log_report_schedules")
        .where({ id: scheduleId })
        .where((q) => q.whereNull("last_sent_for").orWhere("last_sent_for", "<", windowTo))
        .update({ last_sent_for: windowTo, last_sent_at: db.fn.now() });
      return claimed > 0;
    },

    insertDelivery: (row: Omit<DeliveryRow, "sent_at" | "sent_by_name">) =>
      db("daily_log_report_deliveries").insert({
        ...row,
        recipients: json(row.recipients),
        missed: json(row.missed),
      }),

    recentDeliveries: (projectId: string, limit: number) =>
      db<DeliveryRow>("daily_log_report_deliveries as d")
        .leftJoin("user as u", "u.id", "d.sent_by_id")
        .where("d.project_id", projectId)
        .orderBy("d.sent_at", "desc")
        .limit(limit)
        .select<DeliveryRow[]>("d.*", "u.name as sent_by_name"),
  };
}

export type ReportScheduleRepository = ReturnType<typeof reportScheduleRepository>;
