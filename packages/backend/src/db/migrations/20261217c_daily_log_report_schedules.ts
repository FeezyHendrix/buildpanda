import type { Knex } from "knex";

const FREQUENCIES = ["off", "daily", "weekly", "fortnightly", "monthly", "custom"];
const DELIVERY_STATUSES = ["sent", "partial", "failed"];
const TRIGGERS = ["schedule", "manual"];
// Issued period reports. The old CHECK allowed only daily, weekly and monthly,
// so quarterly and longer reports were silently left out of the record.
const OLD_PERIODS = ["daily", "weekly", "monthly"];
const PERIODS = ["daily", "weekly", "fortnightly", "monthly", "quarterly", "semiAnnual", "annual", "custom"];

const check = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");

/**
 * A project's daily log report schedule: who must log on which site days, how
 * often the compiled report goes out, and to whom. Each send is kept as a
 * delivery so "we never got the report" can be answered from the record.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("daily_log_report_schedules", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().unique().references("id").inTable("projects").onDelete("CASCADE");
    table.text("frequency").notNullable().defaultTo("off");
    table.jsonb("send_weekdays").notNullable().defaultTo(JSON.stringify([5]));
    table.jsonb("site_weekdays").notNullable().defaultTo(JSON.stringify([1, 2, 3, 4, 5, 6]));
    table.integer("send_hour").notNullable().defaultTo(18);
    table.jsonb("contributor_user_ids").notNullable().defaultTo("[]");
    table.jsonb("recipient_user_ids").notNullable().defaultTo("[]");
    table.jsonb("external_emails").notNullable().defaultTo("[]");
    table.date("starts_on").notNullable();
    table.date("last_sent_for");
    table.timestamp("last_sent_at", { useTz: true });
    table.text("updated_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(
    `ALTER TABLE daily_log_report_schedules ADD CONSTRAINT daily_log_report_schedules_frequency_check CHECK (frequency IN (${check(FREQUENCIES)}))`,
  );
  await knex.raw(
    "ALTER TABLE daily_log_report_schedules ADD CONSTRAINT daily_log_report_schedules_send_hour_check CHECK (send_hour BETWEEN 0 AND 23)",
  );

  await knex.schema.createTable("daily_log_report_deliveries", (table) => {
    table.text("id").primary();
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.date("range_from").notNullable();
    table.date("range_to").notNullable();
    table.text("trigger").notNullable();
    table.text("status").notNullable();
    table.jsonb("recipients").notNullable();
    table.jsonb("missed").notNullable().defaultTo("[]");
    table.integer("days_logged").notNullable().defaultTo(0);
    table.text("file_name");
    table.text("error");
    table.text("sent_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("sent_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(["project_id", "sent_at"]);
  });
  await knex.raw(
    `ALTER TABLE daily_log_report_deliveries ADD CONSTRAINT daily_log_report_deliveries_status_check CHECK (status IN (${check(DELIVERY_STATUSES)}))`,
  );
  await knex.raw(
    `ALTER TABLE daily_log_report_deliveries ADD CONSTRAINT daily_log_report_deliveries_trigger_check CHECK (trigger IN (${check(TRIGGERS)}))`,
  );

  await knex.raw("ALTER TABLE daily_log_reports DROP CONSTRAINT IF EXISTS daily_log_reports_period_check");
  await knex.raw(`ALTER TABLE daily_log_reports ADD CONSTRAINT daily_log_reports_period_check CHECK (period IN (${check(PERIODS)}))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw("ALTER TABLE daily_log_reports DROP CONSTRAINT IF EXISTS daily_log_reports_period_check");
  await knex("daily_log_reports").whereNotIn("period", OLD_PERIODS).del();
  await knex.raw(`ALTER TABLE daily_log_reports ADD CONSTRAINT daily_log_reports_period_check CHECK (period IN (${check(OLD_PERIODS)}))`);
  await knex.schema.dropTableIfExists("daily_log_report_deliveries");
  await knex.schema.dropTableIfExists("daily_log_report_schedules");
}
