import { onlyVisibleTo } from "./access.ts";
import type { Knex } from "knex";
import type {
  RfiCommentRow,
  RfiDistributionRole,
  RfiDistributionRow,
  RfiEventRow,
  RfiListFilters,
  RfiPriority,
  RfiRow,
  RfiStatus,
  RfiVisibility,
} from "./types.ts";

export interface NewRfiDistributionRecord {
  id: string;
  rfi_id: string;
  user_id: string | null;
  email: string | null;
  name: string | null;
  role: RfiDistributionRole;
  reply_token_hash: string | null;
  token_expires_at: string | null;
}

export interface NewRfiRecord {
  id: string;
  project_id: string;
  subject: string;
    question: string;
    question_html?: string | null;
    status: RfiStatus;
  priority: RfiPriority;
  visibility: RfiVisibility;
  ball_in_court_id: string | null;
  ball_in_court_name: string | null;
  ball_in_court_email: string | null;
  assignee_role: string | null;
  due_date: string | null;
  cost_impact: boolean;
  schedule_impact: boolean;
  created_by_id: string | null;
  document_id: string | null;
  document_version_id: string | null;
  source_markup_id: string | null;
}

export interface RfiUpdatePatch {
  subject?: string;
  question?: string;
  question_html?: string | null;
  status?: RfiStatus;
  priority?: RfiPriority;
  visibility?: RfiVisibility;
  ball_in_court_id?: string | null;
  ball_in_court_name?: string | null;
  ball_in_court_email?: string | null;
  assignee_role?: string | null;
  due_date?: string | null;
  official_response?: string | null;
  official_response_html?: string | null;
  official_responded_by_id?: string | null;
  official_responded_at?: string | null;
  cost_impact?: boolean;
  schedule_impact?: boolean;
  change_request_id?: string | null;
  reopened_count?: number;
  updated_at?: string;
}

export function rfisRepository(db: Knex) {
  const select = [
    "r.id",
    "r.project_id",
    "r.number",
    "r.subject",
      "r.question",
      "r.question_html",
      "r.status",
    "r.priority",
    "r.visibility",
    "r.ball_in_court_id",
    db.raw("COALESCE(r.ball_in_court_name, bic.name) as ball_in_court_name"),
    "r.ball_in_court_email",
    "r.assignee_role",
    "r.due_date",
    "r.official_response",
    "r.official_response_html",
    "r.official_responded_by_id",
    "resp.name as official_responded_by_name",
    "r.official_responded_at",
    "r.cost_impact",
    "r.schedule_impact",
    "r.change_request_id",
    "r.reopened_count",
    "r.created_by_id",
    "cb.name as created_by_name",
    "r.created_at",
    "r.updated_at",
  ];

  function base() {
    return db("rfis as r")
      .leftJoin("user as bic", "bic.id", "r.ball_in_court_id")
      .leftJoin("user as cb", "cb.id", "r.created_by_id")
      .leftJoin("user as resp", "resp.id", "r.official_responded_by_id");
  }

  return {
    /** The joined, selected RFI rows for a sibling (list-repository) to filter. */
    query() {
      return base().select(...select);
    },

    listByProject(
      projectId: string,
      filter: RfiListFilters,
    ): Promise<RfiRow[]> {
      const q = base().where("r.project_id", projectId);
      if (filter.status) q.andWhere("r.status", filter.status);
      if (filter.ballInCourtId) q.andWhere("r.ball_in_court_id", filter.ballInCourtId);
      if (filter.outsiderId) onlyVisibleTo(q, filter.outsiderId);
      if (filter.stageId) q.whereExists(
        db("change_requests as change").select("change.id")
          .where("change.id", db.ref("r.change_request_id"))
          .where("change.project_id", projectId).where("change.stage_id", filter.stageId),
      );
      return q.select(...select).orderBy("r.number", "desc");
    },

    findById(id: string): Promise<RfiRow | undefined> {
      return base().where("r.id", id).select(...select).first();
    },

    /** The name shown for a ball-in-court person picked by id alone. */
    async userName(userId: string): Promise<string | null> {
      const row = await db("user").where({ id: userId }).first<{ name: string | null } | undefined>("name");
      return row?.name ?? null;
    },

    async commentCounts(rfiIds: string[]): Promise<Map<string, number>> {
      if (rfiIds.length === 0) return new Map();
      const rows = await db("rfi_comments")
        .whereIn("rfi_id", rfiIds)
        .groupBy("rfi_id")
        .select("rfi_id")
        .count<{ rfi_id: string; count: string }[]>("id as count");
      return new Map(rows.map((r) => [r.rfi_id, Number(r.count)]));
    },

    async create(record: NewRfiRecord): Promise<RfiRow> {
      const id = await db.transaction(async (trx) => {
        const existing = await trx("rfi_counters")
          .where({ project_id: record.project_id })
          .forUpdate()
          .first<{ next_number: number }>();

        let number: number;
        if (existing) {
          number = existing.next_number;
          await trx("rfi_counters")
            .where({ project_id: record.project_id })
            .update({ next_number: number + 1 });
        } else {
          // No counter row yet — seeded, imported or restored projects can
          // already hold RFIs, so resume from the highest existing number
          // instead of assuming 1 and colliding with the unique (project, number).
          const highest = await trx("rfis")
            .where({ project_id: record.project_id })
            .max({ max: "number" })
            .first<{ max: number | string | null }>();
          number = Number(highest?.max ?? 0) + 1;
          await trx("rfi_counters").insert({
            project_id: record.project_id,
            next_number: number + 1,
          });
        }

        await trx("rfis").insert({ ...record, number });
        return record.id;
      });

      const row = await this.findById(id);
      if (!row) throw new Error("Failed to insert RFI");
      return row;
    },

    async update(id: string, patch: RfiUpdatePatch): Promise<RfiRow | undefined> {
      await db("rfis").where({ id }).update(patch);
      return this.findById(id);
    },

    listComments(rfiId: string): Promise<RfiCommentRow[]> {
      return db<RfiCommentRow>("rfi_comments")
        .where({ rfi_id: rfiId })
        .orderBy("created_at", "asc");
    },

    async addComment(record: {
      id: string;
      rfi_id: string;
      author_id: string;
      author_name: string;
      body: string;
      is_proposed_response: boolean;
      created_at: string;
      content_html?: string | null;
      attachments?: unknown;
      references?: unknown;
    }): Promise<RfiCommentRow> {
      const insertRecord = {
        id: record.id,
        rfi_id: record.rfi_id,
        author_id: record.author_id,
        author_name: record.author_name,
        body: record.body,
        is_proposed_response: record.is_proposed_response,
        created_at: record.created_at,
        content_html: record.content_html ?? null,
        attachments: record.attachments ? JSON.stringify(record.attachments) : null,
        references: record.references ? JSON.stringify(record.references) : null,
      };
      const [row] = await db("rfi_comments").insert(insertRecord).returning("*");
      if (!row) throw new Error("Failed to insert RFI comment");
      return row as RfiCommentRow;
    },

    listEvents(rfiId: string): Promise<RfiEventRow[]> {
      return db<RfiEventRow>("rfi_events")
        .where({ rfi_id: rfiId })
        .orderBy("created_at", "asc");
    },

    async addEvent(record: Omit<RfiEventRow, "created_at">): Promise<void> {
      await db("rfi_events").insert(record);
    },

    listDistribution(rfiId: string): Promise<RfiDistributionRow[]> {
      return db<RfiDistributionRow>("rfi_distribution")
        .where({ rfi_id: rfiId })
        .orderBy("created_at", "asc");
    },

    async addDistribution(record: NewRfiDistributionRecord): Promise<RfiDistributionRow> {
      const [row] = await db("rfi_distribution").insert(record).returning("*");
      if (!row) throw new Error("Failed to insert RFI distribution");
      return row as RfiDistributionRow;
    },

    distributionByTokenHash(hash: string): Promise<RfiDistributionRow | undefined> {
      return db<RfiDistributionRow>("rfi_distribution")
        .where({ reply_token_hash: hash })
        .first();
    },

    async consumeDistributionToken(id: string): Promise<void> {
      await db("rfi_distribution")
        .where({ id })
        .update({ token_consumed_at: new Date().toISOString() });
    },

    listDueForReminder(today: string): Promise<RfiRow[]> {
      return base()
        .whereIn("r.status", ["Open", "InReview"])
        .whereNotNull("r.due_date")
        .andWhere("r.due_date", "<=", today)
        .andWhere((b) => b.whereNull("r.last_reminded_on").orWhere("r.last_reminded_on", "<", today))
        .select(...select);
    },

    async markReminded(id: string, today: string): Promise<void> {
      await db("rfis").where({ id }).update({ last_reminded_on: today });
    },
  };
}

export type RfisRepository = ReturnType<typeof rfisRepository>;
