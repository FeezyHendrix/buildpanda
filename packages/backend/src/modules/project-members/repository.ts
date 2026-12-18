import type { Knex } from "knex";
import type { MemberProject, MemberRow } from "./types.ts";

const ADMIN = `string_to_array(replace(m.role, ' ', ''), ',') && ARRAY['owner', 'admin']`;

export function projectMembersRepository(db: Knex) {
  return {
    project: (projectId: string) =>
      db<MemberProject>("projects").where({ id: projectId }).first("id", "name", "organization_id", "owner_id"),

    /** Company members not yet on the project; owners and admins already see every project. */
    candidates: (projectId: string, organizationId: string) =>
      db("member as m")
        .join("user as u", "u.id", "m.userId")
        .where("m.organizationId", organizationId)
        .whereNot((q) => q.whereRaw(ADMIN))
        .whereNotExists(db("project_members as pm").whereRaw('pm.user_id = m."userId"').where("pm.project_id", projectId))
        .orderBy("u.name")
        .select<{ user_id: string; name: string | null; email: string; role: string }[]>("u.id as user_id", "u.name", "u.email", "m.role"),

    members: (projectId: string) =>
      db("project_members as pm")
        .join("user as u", "u.id", "pm.user_id")
        .leftJoin("member as m", (j) => j.on("m.userId", "pm.user_id").andOn("m.organizationId", "pm.organization_id"))
        .where("pm.project_id", projectId)
        .orderBy("u.name")
        .select<MemberRow[]>("pm.user_id", "u.name", "u.email", "m.role", "pm.grants"),

    member: (projectId: string, userId: string) =>
      db("project_members as pm")
        .join("user as u", "u.id", "pm.user_id")
        .leftJoin("member as m", (j) => j.on("m.userId", "pm.user_id").andOn("m.organizationId", "pm.organization_id"))
        .where({ "pm.project_id": projectId, "pm.user_id": userId })
        .first<MemberRow | undefined>("pm.user_id", "u.name", "u.email", "m.role", "pm.grants"),

    /** The company roles of these people, for checking they belong to the project's company. */
    rolesIn: (organizationId: string, userIds: string[]) =>
      db("member").where({ organizationId }).whereIn("userId", userIds).select<{ userId: string; role: string }[]>("userId", "role"),

    /** Adds and returns the people who were not on the project already. */
    async add(projectId: string, organizationId: string, userIds: string[], addedById: string): Promise<string[]> {
      if (userIds.length === 0) return [];
      const rows = await db("project_members")
        .insert(userIds.map((userId) => ({ project_id: projectId, user_id: userId, organization_id: organizationId, added_by_id: addedById })))
        .onConflict(["project_id", "user_id"])
        .ignore()
        .returning<{ user_id: string }[]>("user_id");
      return rows.map((r) => r.user_id);
    },

    remove: (projectId: string, userId: string) => db("project_members").where({ project_id: projectId, user_id: userId }).del(),

    setGrants: (projectId: string, userId: string, grants: Record<string, string[]> | null) =>
      db("project_members").where({ project_id: projectId, user_id: userId }).update({ grants: grants === null ? null : JSON.stringify(grants) }),
  };
}

export type ProjectMembersRepository = ReturnType<typeof projectMembersRepository>;
