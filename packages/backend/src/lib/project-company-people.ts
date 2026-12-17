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
