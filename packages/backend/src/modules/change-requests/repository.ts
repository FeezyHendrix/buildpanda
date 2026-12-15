import type { Knex } from "knex";
import { generateId } from "../../lib/ids.ts";
import type {
  ChangeRequestListQuery,
  ChangeCommentRow,
  ChangeDelayRow,
  ChangeRequestRow,
  ChangeStatus,
  ChangeStatusCountRow,
  ChangeType,
  Currency,
} from "./types.ts";

export interface NewChangeRequestRecord {
  attachment_file_ids?: string;
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  description_html: string | null;
  reason: string | null;
  reason_html: string | null;
  status: ChangeStatus;
  type: ChangeType;
  cost_impact: string;
  time_impact_days: number;
  currency: Currency;
  submitted_by_id: string | null;
  assignee_id?: string | null;
  stage_id?: string | null;
  rfi_id?: string | null;
}

export interface ChangeRequestUpdatePatch {
  attachment_file_ids?: string;
  title?: string;
  description?: string | null;
  description_html?: string | null;
  reason?: string | null;
  reason_html?: string | null;
  status?: ChangeStatus;
  cost_impact?: string;
  time_impact_days?: number;
  currency?: Currency;
  decided_by_id?: string | null;
  decided_at?: string | null;
  assignee_id?: string | null;
  estimate_id?: string | null;
  type?: ChangeType;
  stage_id?: string | null;
  rfi_id?: string | null;
  days_awarded?: number | null;
  days_applied?: number;
  rejected_reason?: string | null;
  submitted_at?: string | null;
  revisions?: string;
  updated_at?: string;
}

const SELECT = [
  "c.id", "c.attachment_file_ids",
  "c.project_id",
  "c.title",
  "c.description",
  "c.description_html",
  "c.reason",
  "c.reason_html",
  "c.status",
  "c.type",
  "c.stage_id",
  "c.rfi_id",
  "c.days_awarded",
  "c.rejected_reason",
  "c.submitted_at",
  "c.revisions",
  "c.cost_impact",
  "c.time_impact_days",
  "c.currency",
  "c.submitted_by_id",
  "sb.name as submitted_by_name",
  "c.decided_by_id",
  "u.name as decided_by_name",
  "c.decided_at",
  "c.assignee_id",
  "c.estimate_id",
  "asg.name as assignee_name",
  "c.created_at",
  "c.updated_at",
] as const;

export function changeRequestsRepository(db: Knex) {
  // projects.estimate_id arrives with the handoff workstream; until then a
  // variation is recorded without an estimate reference.
  const hasProjectEstimate = db.schema.hasColumn("projects", "estimate_id").catch(() => false);

  function base() {
    return db("change_requests as c")
      .leftJoin("user as u", "u.id", "c.decided_by_id")
      .leftJoin("user as sb", "sb.id", "c.submitted_by_id")
      .leftJoin("user as asg", "asg.id", "c.assignee_id");
  }

  return {
    async projectEstimateId(projectId: string): Promise<string | null> {
      if (!(await hasProjectEstimate)) return null;
      const row = await db("projects").where({ id: projectId }).select("estimate_id").first();
      return (row?.estimate_id as string | null | undefined) ?? null;
    },
    async listByProject(projectId: string, query: ChangeRequestListQuery, page: number, pageSize: number): Promise<{ rows: ChangeRequestRow[]; total: number }> {
      const filtered = () => {
        const q = base().where("c.project_id", projectId);
        if (query.status) q.andWhere("c.status", query.status);
        if (query.type?.length) q.whereIn("c.type", query.type);
        if (query.q) {
          const like = `%${query.q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
          q.andWhere((b) => b.whereILike("c.title", like).orWhereILike("c.description", like).orWhereILike("c.reason", like));
        }
        if (query.costFrom !== undefined || query.costTo !== undefined) {
          q.andWhere("c.currency", query.currency ?? "NGN");
          if (query.costFrom !== undefined) q.andWhere("c.cost_impact", ">=", String(query.costFrom));
          if (query.costTo !== undefined) q.andWhere("c.cost_impact", "<=", String(query.costTo));
        }
        return q;
      };
      const counted = (await filtered().count("c.id as count")) as { count: string }[];
      const rows = await filtered().select(...SELECT).orderBy("c.created_at", "desc").limit(pageSize).offset((page - 1) * pageSize);
      return { rows, total: Number(counted[0]?.count ?? 0) };
    },

    findById(id: string): Promise<ChangeRequestRow | undefined> {
      return base().where("c.id", id).select(...SELECT).first();
    },

    countsByStatus(projectId: string): Promise<ChangeStatusCountRow[]> {
      return db("change_requests")
        .where({ project_id: projectId })
        .groupBy("status")
        .select("status")
        .count<ChangeStatusCountRow[]>("id as count");
    },

    async commentCounts(ids: string[]): Promise<Map<string, number>> {
      if (ids.length === 0) return new Map();
      const rows = await db("change_request_comments")
        .whereIn("change_request_id", ids)
        .groupBy("change_request_id")
        .select("change_request_id")
        .count<{ change_request_id: string; count: string }[]>("id as count");
      return new Map(rows.map((r) => [r.change_request_id, Number(r.count)]));
    },

    async create(record: NewChangeRequestRecord): Promise<ChangeRequestRow> {
      await db("change_requests").insert(record);
      const row = await this.findById(record.id);
      if (!row) throw new Error("Failed to insert change request");
      return row;
    },

    async update(id: string, patch: ChangeRequestUpdatePatch): Promise<ChangeRequestRow | undefined> {
      await db("change_requests").where({ id }).update(patch);
      return this.findById(id);
    },

    async remove(id: string): Promise<void> {
      await db("change_requests").where({ id }).del();
    },

    /** RFIs converted into this change; deleting it would orphan their trail. */
    async countReferencingRfis(changeRequestId: string): Promise<number> {
      const rows = await db("rfis")
        .where({ change_request_id: changeRequestId })
        .count<{ count: string }[]>("id as count");
      return Number(rows[0]?.count ?? 0);
    },

    /**
     * The delays every one of these claims cites, in one query. Joined to the
     * activity because a delay id on its own tells a reader nothing.
     */
    delaysForChanges(changeRequestIds: string[]): Promise<ChangeDelayRow[]> {
      if (changeRequestIds.length === 0) return Promise.resolve([]);
      return db("change_request_delays as l")
        .join("activity_delays as d", "d.id", "l.delay_id")
        .join("activities as a", "a.id", "d.activity_id")
        .whereIn("l.change_request_id", changeRequestIds)
        .orderBy("d.started_at", "asc")
        .select<ChangeDelayRow[]>(
          "d.id",
          "l.change_request_id",
          "d.activity_id",
          "a.name as activity_name",
          "d.reason_code",
          "d.days_lost",
          "d.culpability",
          "d.eot_claimable",
          "d.started_at",
        );
    },

    /** The cited delays on this project, with the culpability that qualifies them. */
    delaysByIds(projectId: string, ids: string[]): Promise<ChangeDelayRow[]> {
      if (ids.length === 0) return Promise.resolve([]);
      return db("activity_delays as d")
        .join("activities as a", "a.id", "d.activity_id")
        .where("a.project_id", projectId)
        .whereIn("d.id", ids)
        .select<ChangeDelayRow[]>(
          "d.id",
          db.raw("NULL as change_request_id"),
          "d.activity_id",
          "a.name as activity_name",
          "d.reason_code",
          "d.days_lost",
          "d.culpability",
          "d.eot_claimable",
          "d.started_at",
        );
    },

    async replaceDelayLinks(changeRequestId: string, delayIds: string[]): Promise<void> {
      await db.transaction(async (trx) => {
        await trx("change_request_delays").where({ change_request_id: changeRequestId }).delete();
        if (delayIds.length > 0) {
          await trx("change_request_delays").insert(
            delayIds.map((delayId) => ({
              id: generateId("crd"),
              change_request_id: changeRequestId,
              delay_id: delayId,
            })),
          );
        }
      });
    },

    findComment(changeRequestId: string, id: string) { return db("change_request_comments").where({ change_request_id: changeRequestId, id }).first("id"); },
    listComments(changeRequestId: string): Promise<ChangeCommentRow[]> {
      return db<ChangeCommentRow>("change_request_comments")
        .where({ change_request_id: changeRequestId })
        .orderBy("created_at", "asc");
    },

    async addComment(record: ChangeCommentRow): Promise<ChangeCommentRow> {
      const [row] = await db("change_request_comments").insert({ ...record, attachment_file_ids: JSON.stringify(record.attachment_file_ids ?? []) }).returning("*");
      if (!row) throw new Error("Failed to insert comment");
      return row as ChangeCommentRow;
    },

    listBudgetLinks(changeRequestId: string): Promise<BudgetLinkRow[]> {
      return db<BudgetLinkRow>("change_request_budget_links")
        .where({ change_request_id: changeRequestId })
        .select("id", "change_request_id", "budget_category_id", "amount", "committed");
    },

    async replaceBudgetLinks(
      changeRequestId: string,
      links: NewBudgetLinkRecord[],
    ): Promise<void> {
      await db.transaction(async (trx) => {
        await trx("change_request_budget_links")
          .where({ change_request_id: changeRequestId })
          .delete();
        if (links.length > 0) {
          await trx("change_request_budget_links").insert(links);
        }
      });
    },
  };
}

export interface BudgetLinkRow {
  id: string;
  change_request_id: string;
  budget_category_id: string;
  amount: string;
  committed: boolean;
}

export interface NewBudgetLinkRecord {
  id: string;
  change_request_id: string;
  budget_category_id: string;
  amount: string;
  committed: boolean;
}

export type ChangeRequestsRepository = ReturnType<typeof changeRequestsRepository>;
