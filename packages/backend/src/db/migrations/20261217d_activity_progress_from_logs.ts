import type { Knex } from "knex";

const METHODS = ["ai_log", "quantity", "hours"];
const SOURCES = ["panda_ai", "quantity", "hours", "manual"];
const check = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");

/**
 * Activity progress read from the daily logs. A project picks how: Panda AI
 * reading the entries, quantity done against a planned quantity, or hours
 * logged against planned hours. Every change to an activity's percentage is
 * kept with where it came from, because it feeds stage progress and valuations.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("activity_progress_settings", (table) => {
    table.text("project_id").primary().references("id").inTable("projects").onDelete("CASCADE");
    table.text("method").notNullable().defaultTo("ai_log");
    table.text("updated_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`ALTER TABLE activity_progress_settings ADD CONSTRAINT activity_progress_settings_method_check CHECK (method IN (${check(METHODS)}))`);

  await knex.schema.alterTable("activities", (table) => {
    table.decimal("planned_quantity", 14, 3);
    table.text("quantity_unit");
    table.decimal("planned_hours", 10, 2);
  });

  await knex.schema.alterTable("daily_log_activities", (table) => {
    table.decimal("quantity_done", 14, 3);
  });

  await knex.schema.createTable("activity_progress_events", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.text("activity_id").notNullable().references("id").inTable("activities").onDelete("CASCADE");
    table.text("source").notNullable();
    table.decimal("percent_before", 5, 2).notNullable();
    table.decimal("percent_after", 5, 2).notNullable();
    table.decimal("quantity_done", 14, 3);
    table.date("log_date");
    table.text("entry_id");
    table.text("evidence");
    table.text("actor_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("actor_name");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(["project_id", "created_at"]);
    table.index(["activity_id", "created_at"]);
  });
  await knex.raw(`ALTER TABLE activity_progress_events ADD CONSTRAINT activity_progress_events_source_check CHECK (source IN (${check(SOURCES)}))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("activity_progress_events");
  await knex.schema.alterTable("daily_log_activities", (table) => {
    table.dropColumn("quantity_done");
  });
  await knex.schema.alterTable("activities", (table) => {
    table.dropColumns("planned_quantity", "quantity_unit", "planned_hours");
  });
  await knex.schema.dropTableIfExists("activity_progress_settings");
}
