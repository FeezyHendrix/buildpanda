import type { Knex } from "knex";
import { randomUUID } from "node:crypto";

const AUDIENCES = ["surveyor", "trade", "interiors"] as const;
const LENGTH_UNITS = ["m", "mm"] as const;
const check = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(", ");

// A take-off is the folder a person measures in: its drawings, the sessions
// measured on them and, later, the documents made from them. It needs no
// proposal; a proposal is an optional link. Drawings keep one store
// (proposal_plans) so revisions behave the same with or without a proposal.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("takeoffs", (table) => {
    table.text("id").primary();
    table.text("org_id").notNullable().references("id").inTable("organization").onDelete("CASCADE");
    table.text("title").notNullable();
    table.text("audience").notNullable().defaultTo("surveyor");
    table.text("length_unit").notNullable().defaultTo("m");
    table.text("proposal_id").references("id").inTable("proposals").onDelete("SET NULL");
    table.text("created_by").references("id").inTable("user").onDelete("SET NULL");
    table.timestamps(true, true);
    table.index(["org_id", "updated_at"]);
  });
  await knex.raw(`ALTER TABLE takeoffs ADD CONSTRAINT takeoffs_audience_check CHECK (audience IN (${check(AUDIENCES)}))`);
  await knex.raw(`ALTER TABLE takeoffs ADD CONSTRAINT takeoffs_length_unit_check CHECK (length_unit IN (${check(LENGTH_UNITS)}))`);
  // one folder per proposal, so a proposal's tabs and the Measure area agree
  await knex.raw("CREATE UNIQUE INDEX takeoffs_proposal_id_unique ON takeoffs (proposal_id) WHERE proposal_id IS NOT NULL");

  await knex.schema.alterTable("proposal_plans", (table) => {
    table.text("takeoff_id").references("id").inTable("takeoffs").onDelete("CASCADE");
    table.index(["takeoff_id", "sort"]);
  });
  await knex.raw("ALTER TABLE proposal_plans ALTER COLUMN proposal_id DROP NOT NULL");
  await knex.raw(
    "ALTER TABLE proposal_plans ADD CONSTRAINT proposal_plans_owner_check CHECK (proposal_id IS NOT NULL OR takeoff_id IS NOT NULL)",
  );
  await knex.schema.alterTable("precon_sessions", (table) => {
    table.text("takeoff_id").references("id").inTable("takeoffs").onDelete("SET NULL");
    table.index(["takeoff_id"]);
  });

  // Existing work: one folder per proposal that already has drawings or
  // sessions, and one per session that was uploaded with no proposal.
  const proposals = (await knex("proposals as p")
    .whereExists(knex("proposal_plans").whereRaw("proposal_plans.proposal_id = p.id"))
    .orWhereExists(knex("precon_sessions").whereRaw("precon_sessions.proposal_id = p.id"))
    .select("p.id", "p.org_id", "p.title", "p.created_by")) as { id: string; org_id: string; title: string | null; created_by: string | null }[];
  if (proposals.length > 0) {
    await knex.batchInsert(
      "takeoffs",
      proposals.map((p) => ({ id: `tkf_${randomUUID()}`, org_id: p.org_id, title: p.title ?? "Take-off", proposal_id: p.id, created_by: p.created_by })),
      200,
    );
  }
  const loose = (await knex("precon_sessions")
    .whereNull("proposal_id")
    .whereNotNull("org_id")
    .select("id", "org_id", "title", "created_by")) as { id: string; org_id: string; title: string; created_by: string | null }[];
  for (const s of loose) {
    const id = `tkf_${randomUUID()}`;
    await knex("takeoffs").insert({ id, org_id: s.org_id, title: s.title, created_by: s.created_by });
    await knex("precon_sessions").where({ id: s.id }).update({ takeoff_id: id });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable("precon_sessions", (table) => {
    table.dropIndex(["takeoff_id"]);
    table.dropColumn("takeoff_id");
  });
  await knex.raw("ALTER TABLE proposal_plans DROP CONSTRAINT IF EXISTS proposal_plans_owner_check");
  // a drawing that never had a proposal cannot exist in the old schema
  await knex("proposal_plans").whereNull("proposal_id").delete();
  await knex.raw("ALTER TABLE proposal_plans ALTER COLUMN proposal_id SET NOT NULL");
  await knex.schema.alterTable("proposal_plans", (table) => {
    table.dropIndex(["takeoff_id", "sort"]);
    table.dropColumn("takeoff_id");
  });
  await knex.schema.dropTable("takeoffs");
}
