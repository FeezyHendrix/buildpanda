import type { Knex } from "knex";

/**
 * Programmes are scheduled from their links, as in Microsoft Project. Each
 * activity gets a constraint (when it may be placed) and a scheduling mode
 * (auto: placed by its links; manual: keeps its dates). Every activity that
 * exists already had its start typed in or imported, which in Microsoft Project
 * means "start no earlier than" that date, so nothing moves at this migration.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable("activities", (table) => {
    table.text("constraint_type").notNullable().defaultTo("ASAP");
    table.timestamp("constraint_date", { useTz: true });
    table.text("scheduling_mode").notNullable().defaultTo("auto");
  });
  await knex.raw(`ALTER TABLE activities ADD CONSTRAINT activities_constraint_type_check
    CHECK (constraint_type IN ('ASAP', 'SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'))`);
  await knex.raw(`ALTER TABLE activities ADD CONSTRAINT activities_constraint_date_check
    CHECK (constraint_type = 'ASAP' OR constraint_date IS NOT NULL)`);
  await knex.raw(`ALTER TABLE activities ADD CONSTRAINT activities_scheduling_mode_check
    CHECK (scheduling_mode IN ('auto', 'manual'))`);
  await knex.raw(`UPDATE activities SET constraint_type = 'SNET', constraint_date = planned_start_at`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw("ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_constraint_type_check");
  await knex.raw("ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_constraint_date_check");
  await knex.raw("ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_scheduling_mode_check");
  await knex.schema.alterTable("activities", (table) => {
    table.dropColumn("constraint_type");
    table.dropColumn("constraint_date");
    table.dropColumn("scheduling_mode");
  });
}
