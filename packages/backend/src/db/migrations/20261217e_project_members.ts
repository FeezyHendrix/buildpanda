import type { Knex } from "knex";

/**
 * Company members are now added to projects one by one. A workspace owner or
 * admin still sees every company project; anyone else sees the projects they
 * are a member of. Everyone keeps today's access: each existing member is added
 * to every existing project of their company, so nobody has to be re-invited.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("project_members", (table) => {
    table.text("project_id").notNullable().references("id").inTable("projects").onDelete("CASCADE");
    table.text("user_id").notNullable().references("id").inTable("user").onDelete("CASCADE");
    table.text("organization_id").notNullable().references("id").inTable("organization").onDelete("CASCADE");
    // null: what their company role allows. A set: exactly what they get on this project.
    table.jsonb("grants");
    table.text("added_by_id").references("id").inTable("user").onDelete("SET NULL");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.primary(["project_id", "user_id"]);
    table.index(["user_id"]);
  });

  await knex.raw(`
    INSERT INTO project_members (project_id, user_id, organization_id)
    SELECT p.id, m."userId", m."organizationId"
    FROM member m
    JOIN projects p ON p.organization_id = m."organizationId"
    WHERE NOT (string_to_array(replace(m.role, ' ', ''), ',') && ARRAY['owner', 'admin'])
    ON CONFLICT DO NOTHING
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("project_members");
}
