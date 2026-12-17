import type { Knex } from "knex";

const check = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");

/**
 * Three records a site diary entry can carry beyond its text. Visitors and
 * escalations are written with the entry and belong to it, so voiding the
 * entry voids them. A possible delay is Panda AI's reading of an entry: a
 * manager confirms it into the delay register (which moves the programme) or
 * dismisses it, and either way the decision is kept.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("daily_log_visitors", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.text("entry_id").notNullable().references("id").inTable("daily_log_entries").onDelete("CASCADE");
    table.text("name").notNullable();
    table.text("company");
    table.text("purpose");
    table.text("time_in");
    table.text("time_out");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(["entry_id"]);
  });

  await knex.schema.createTable("daily_log_escalations", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.text("entry_id").notNullable().references("id").inTable("daily_log_entries").onDelete("CASCADE");
    table.date("log_date").notNullable();
    table.text("title").notNullable();
    table.text("details");
    table.text("priority").notNullable().defaultTo("normal");
    table.text("escalated_to_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("raised_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("raised_by_name").notNullable();
    table.text("status").notNullable().defaultTo("open");
    table.text("resolution");
    table.text("resolved_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("resolved_by_name");
    table.timestamp("resolved_at", { useTz: true });
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(["entry_id"]);
    table.index(["project_id", "status"]);
  });
  await knex.raw(`ALTER TABLE daily_log_escalations ADD CONSTRAINT daily_log_escalations_priority_check CHECK (priority IN (${check(["normal", "urgent"])}))`);
  await knex.raw(`ALTER TABLE daily_log_escalations ADD CONSTRAINT daily_log_escalations_status_check CHECK (status IN (${check(["open", "resolved"])}))`);

  await knex.schema.createTable("possible_delays", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.text("activity_id").notNullable().references("id").inTable("activities").onDelete("CASCADE");
    table.text("entry_id").notNullable().references("id").inTable("daily_log_entries").onDelete("CASCADE");
    table.date("log_date").notNullable();
    table.text("reason_code").notNullable().references("code").inTable("delay_reasons").onDelete("RESTRICT");
    table.text("summary").notNullable();
    table.text("evidence").notNullable();
    table.integer("days_lost");
    table.text("status").notNullable().defaultTo("pending");
    table.text("delay_id").references("id").inTable("activity_delays").onDelete("SET NULL");
    table.text("decided_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.text("decided_by_name");
    table.timestamp("decided_at", { useTz: true });
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(["entry_id", "activity_id"]);
    table.index(["project_id", "status"]);
  });
  await knex.raw(`ALTER TABLE possible_delays ADD CONSTRAINT possible_delays_status_check CHECK (status IN (${check(["pending", "confirmed", "dismissed"])}))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("possible_delays");
  await knex.schema.dropTableIfExists("daily_log_escalations");
  await knex.schema.dropTableIfExists("daily_log_visitors");
}
