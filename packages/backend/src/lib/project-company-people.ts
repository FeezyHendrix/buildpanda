import type { Knex } from "knex";

/**
 * Company members who reach a project: those who run the company (owner,
 * admin) and those added to the project. Returns the `member as m` query joined
 * to `user as u`; callers choose the columns.
 */
export function companyPeopleOnProject(db: Knex, projectId: string, organizationId: string): Knex.QueryBuilder {
  return db("member as m")
    .join("user as u", "u.id", "m.userId")
    .where("m.organizationId", organizationId)
    .where((q) =>
      q.whereRaw(`string_to_array(replace(m.role, ' ', ''), ',') && ARRAY['owner', 'admin']`)
        .orWhereExists(db("project_members as pm").whereRaw('pm.user_id = m."userId"').where("pm.project_id", projectId)),
    );
}

/**
 * Someone who stops being a company owner or admin keeps the company projects
 * they could see, as an added member of each, so a role change never takes a
 * project away without anyone choosing to.
 */
export async function keepCompanyProjects(db: Knex, organizationId: string, userId: string): Promise<void> {
  await db.raw(
    `INSERT INTO project_members (project_id, user_id, organization_id)
     SELECT p.id, ?, p.organization_id FROM projects p WHERE p.organization_id = ?
     ON CONFLICT DO NOTHING`,
    [userId, organizationId],
  );
}
