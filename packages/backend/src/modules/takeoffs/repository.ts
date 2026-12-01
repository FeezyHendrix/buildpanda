import type { Knex } from "knex";
import type { TakeoffListRow, TakeoffRow } from "./types.ts";

export type TakeoffsRepository = ReturnType<typeof takeoffsRepository>;

export function takeoffsRepository(db: Knex) {
  return {
    byId: (id: string, orgId: string) => db<TakeoffRow>("takeoffs").where({ id, org_id: orgId }).first(),
    byProposal: (proposalId: string) => db<TakeoffRow>("takeoffs").where({ proposal_id: proposalId }).first(),

    // Counts follow the folder rule: its own drawings and sessions, plus the
    // linked proposal's. Two grouped subqueries, never a query per take-off.
    listByOrg: (orgId: string) =>
      db("takeoffs as t")
        .leftJoin("proposals as p", "p.id", "t.proposal_id")
        .where("t.org_id", orgId)
        .orderBy("t.updated_at", "desc")
        .select<TakeoffListRow[]>(
          "t.*",
          "p.title as proposal_title",
          db.raw(
            `(SELECT count(*) FROM proposal_plans pp WHERE pp.revision_status = 'current'
               AND (pp.takeoff_id = t.id OR (t.proposal_id IS NOT NULL AND pp.proposal_id = t.proposal_id))) as drawing_count`,
          ),
          db.raw(
            `(SELECT count(*) FROM precon_sessions s WHERE s.superseded_by IS NULL
               AND (s.takeoff_id = t.id OR (t.proposal_id IS NOT NULL AND s.proposal_id = t.proposal_id))) as session_count`,
          ),
        ),

    // Estimate lines that came from this folder's own measurements: while any
    // exist, the proposal's estimate still stands on the take-off.
    appliedLineCount: async (takeoffId: string): Promise<number> => {
      const row = await db("estimate_items as e")
        .join("precon_sessions as s", "s.id", "e.takeoff_session_id")
        .where("s.takeoff_id", takeoffId)
        .count<{ count: string }[]>("e.id as count")
        .first();
      return Number(row?.count ?? 0);
    },

    insert: async (row: Omit<TakeoffRow, "created_at" | "updated_at">) => {
      const [inserted] = await db<TakeoffRow>("takeoffs").insert(row).returning("*");
      return inserted!;
    },

    // The partial unique index makes the second of two racing inserts a no-op.
    insertForProposal: async (row: Omit<TakeoffRow, "created_at" | "updated_at"> & { proposal_id: string }) => {
      await db.raw(
        `INSERT INTO takeoffs (id, org_id, title, audience, length_unit, proposal_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (proposal_id) WHERE proposal_id IS NOT NULL DO NOTHING`,
        [row.id, row.org_id, row.title, row.audience, row.length_unit, row.proposal_id, row.created_by],
      );
    },

    update: async (id: string, patch: Partial<Pick<TakeoffRow, "title" | "audience" | "length_unit" | "proposal_id">>) => {
      const [updated] = await db<TakeoffRow>("takeoffs")
        .where({ id })
        .update({ ...patch, updated_at: db.fn.now() })
        .returning("*");
      return updated!;
    },

    // drawings and documents go with the folder (ON DELETE CASCADE)
    remove: (id: string) => db<TakeoffRow>("takeoffs").where({ id }).delete(),

    touch: (id: string) => db<TakeoffRow>("takeoffs").where({ id }).update({ updated_at: db.fn.now() }),
  };
}
