import type { Knex } from "knex";
import { canProjectPermission } from "../../lib/authorization.ts";
import { companyPeopleOnProject } from "../../lib/project-company-people.ts";
import { accessContextRepository } from "./repository.ts";
import { resolveAccessContext } from "./service.ts";

export interface ProjectPerson {
  id: string;
  name: string;
}

/**
 * Everyone who reaches the project (its owner, the company people on it and
 * the active participants) and holds `resource:action` there, by the same
 * check the routes run. Used to pick who a notice goes to.
 */
export async function projectPeopleWith(db: Knex, projectId: string, resource: string, action: string): Promise<ProjectPerson[]> {
  const project = await db("projects").where({ id: projectId }).first<{ id: string; owner_id: string | null; organization_id: string | null } | undefined>("id", "owner_id", "organization_id");
  if (!project) return [];
  const [owner, company, participants] = await Promise.all([
    project.owner_id ? db("user").where({ id: project.owner_id }).select<ProjectPerson[]>("id", "name") : Promise.resolve([] as ProjectPerson[]),
    project.organization_id ? companyPeopleOnProject(db, project.id, project.organization_id).select<ProjectPerson[]>("u.id", "u.name") : Promise.resolve([] as ProjectPerson[]),
    db("project_participants as p").join("user as u", "u.id", "p.user_id")
      .where({ "p.project_id": project.id, "p.status": "active" }).select<ProjectPerson[]>("u.id", "u.name"),
  ]);
  const people = new Map<string, ProjectPerson>();
  for (const person of [...owner, ...company, ...participants]) people.set(person.id, person);
  const loaded = await accessContextRepository(db).loadMany([...people.keys()]);
  const scope = { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id };
  return [...people.values()]
    .filter((person) => {
      const rows = loaded.get(person.id);
      return rows ? canProjectPermission(scope, resolveAccessContext(person.id, rows), resource, action) : false;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** What one person's company role allows, as resource -> actions, before any project adjustment. */
export async function companyRolePermissions(db: Knex, userId: string, organizationId: string): Promise<Record<string, string[]>> {
  const rows = (await accessContextRepository(db).loadMany([userId])).get(userId);
  if (!rows) return {};
  const map = resolveAccessContext(userId, rows).orgPermissions.get(organizationId);
  return map ? Object.fromEntries([...map].map(([resource, actions]) => [resource, [...actions]])) : {};
}
