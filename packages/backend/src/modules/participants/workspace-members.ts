import type { Knex } from "knex";
import { isWorkspaceAdmin } from "../../lib/authorization.ts";
import { companyPeopleOnProject } from "../../lib/project-company-people.ts";
import type { TeamEntry } from "./types.ts";

interface MemberRow {
  user_id: string;
  name: string | null;
  email: string;
  role: string;
  added_at: Date | string | null;
  grants: Record<string, string[]> | null;
}

/** "employee,foreman" shows as the custom role it carries; a built-in role as itself. */
function shownRole(roleField: string): string {
  const tokens = roleField.split(",").map((t) => t.trim()).filter(Boolean);
  return `workspace_${tokens.find((t) => t !== "employee") ?? tokens[0] ?? "member"}`;
}

const iso = (v: Date | string) => (v instanceof Date ? v.toISOString() : String(v));

/**
 * The company's own people on this project: those who run the company, who see
 * every project, and those added to it. Their access comes from the company,
 * so it is managed on My Team and with "Add member", not as an invitation.
 */
export async function workspaceTeamEntries(
  db: Knex,
  project: { id: string; organization_id: string | null; created_at: Date | string },
  alreadyListed: Set<string>,
): Promise<TeamEntry[]> {
  if (!project.organization_id) return [];
  const rows = await companyPeopleOnProject(db, project.id, project.organization_id)
    .leftJoin("project_members as added", (j) => j.on("added.user_id", "m.userId").andOnVal("added.project_id", project.id))
    .orderBy("u.name")
    .select<MemberRow[]>("u.id as user_id", "u.name", "u.email", "m.role", "added.created_at as added_at", "added.grants");
  return rows
    .filter((row) => !alreadyListed.has(row.user_id))
    .map((row) => ({
      id: `member-${row.user_id}`,
      projectId: project.id,
      userId: row.user_id,
      name: row.name,
      email: row.email,
      role: shownRole(row.role),
      side: "contractor",
      status: "active",
      permissions: {},
      // Set when an owner or admin changed what they can do on this project.
      grants: row.grants ?? null,
      source: "workspace",
      // An owner or admin is on every project by their role; only an added member can be taken off.
      addedToProject: !isWorkspaceAdmin(row.role),
      createdAt: iso(row.added_at ?? project.created_at),
    }));
}
