import type { Knex } from "knex";

const KINDS = ["schedule", "quote", "order", "custom"] as const;
const check = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(", ");

// A document made from a take-off's measurements: a schedule, a quote, an
// order list. It is a record of what was produced and from which measurements,
// so it keeps its own lines (the figures as they stood) beside the row ids and
// versions they came from. That is what lets it say when it is out of date.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("takeoff_documents", (table) => {
    table.text("id").primary();
    table.text("takeoff_id").notNullable().references("id").inTable("takeoffs").onDelete("CASCADE");
    table.text("title").notNullable();
    table.text("kind").notNullable().defaultTo("custom");
    // what the person asked for, in their words
    table.text("request").notNullable();
    table.text("intro");
    table.text("notes");
    table.jsonb("columns").notNullable().defaultTo("[]");
    table.jsonb("sections").notNullable().defaultTo("[]");
    table.text("created_by").references("id").inTable("user").onDelete("SET NULL");
    table.text("edited_by").references("id").inTable("user").onDelete("SET NULL");
    // when the lines were last taken from the measurements
    table.timestamp("refreshed_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamps(true, true);
    table.index(["takeoff_id", "created_at"]);
  });
  await knex.raw(`ALTER TABLE takeoff_documents ADD CONSTRAINT takeoff_documents_kind_check CHECK (kind IN (${check(KINDS)}))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable("takeoff_documents");
}
