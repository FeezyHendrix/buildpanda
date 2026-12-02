import type { Knex } from "knex";

const BASES = ["value", "duration", "count"] as const;
const check = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(", ");

// One reading of a project's construction progress per day it changed. The
// Build Stages page compares today with the last reading of the previous
// month, so "vs last month" is a recorded fact and not a guess. Readings are
// kept, never edited after their day: they are the progress history.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("project_progress_snapshots", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.date("recorded_on").notNullable();
    table.integer("percent").notNullable();
    // how the stages were weighted when this reading was taken
    table.text("basis").notNullable();
    table.integer("stage_count").notNullable();
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(["project_id", "recorded_on"]);
  });
  await knex.raw(`ALTER TABLE project_progress_snapshots ADD CONSTRAINT project_progress_snapshots_basis_check CHECK (basis IN (${check(BASES)}))`);
  await knex.raw(`ALTER TABLE project_progress_snapshots ADD CONSTRAINT project_progress_snapshots_percent_check CHECK (percent BETWEEN 0 AND 100)`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable("project_progress_snapshots");
}
