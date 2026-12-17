import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { isWorkspaceAdmin } from "../../lib/authorization.ts";
import { statement } from "../../lib/permissions.ts";
import type { ProjectMembersRepository } from "./repository.ts";
import type { MemberCandidate, MemberProject, MembersDeps, ProjectMember } from "./types.ts";

function companyProject(project: MemberProject | undefined): MemberProject & { organization_id: string } {
  if (!project) throw new NotFoundError("Project");
  if (!project.organization_id) throw new BadRequestError("Only a company project has company members.");
  return project as MemberProject & { organization_id: string };
}

/** Only resources and actions that exist; anything else would be a grant nobody can check. */
function validGrants(grants: Record<string, string[]>): Record<string, string[]> {
  const catalog = statement as Record<string, readonly string[]>;
  const out: Record<string, string[]> = {};
  for (const [resource, actions] of Object.entries(grants)) {
    const known = catalog[resource];
    if (!known) throw new BadRequestError(`Unknown area "${resource}".`);
    const bad = actions.find((a) => !known.includes(a));
    if (bad) throw new BadRequestError(`"${bad}" is not an action on ${resource}.`);
    out[resource] = [...new Set(actions)];
  }
  return out;
}

export function projectMembersService(repo: ProjectMembersRepository, deps: MembersDeps) {
  return {
    async candidates(projectId: string): Promise<MemberCandidate[]> {
      const project = companyProject(await repo.project(projectId));
      return (await repo.candidates(project.id, project.organization_id)).map((r) => ({
        userId: r.user_id, name: r.name?.trim() || r.email, email: r.email, workspaceRole: r.role,
      }));
    },

    async list(projectId: string): Promise<ProjectMember[]> {
      return (await repo.members(projectId)).map((r) => ({
        userId: r.user_id, name: r.name?.trim() || r.email, email: r.email, workspaceRole: r.role ?? "member", grants: r.grants,
      }));
    },

    /** Adds company members to the project and tells each one; returns how many were new. */
    async add(projectId: string, userIds: string[], actor: { id: string; name: string }): Promise<{ added: number }> {
      const project = companyProject(await repo.project(projectId));
      const unique = [...new Set(userIds)];
      const roles = new Map((await repo.rolesIn(project.organization_id, unique)).map((r) => [r.userId, r.role]));
      const outsider = unique.find((id) => !roles.has(id));
      if (outsider) throw new BadRequestError("Only people in your company can be added. Invite anyone else by email.");
      // Owners and admins already see every project; adding them changes nothing.
      const added = await repo.add(project.id, project.organization_id, unique.filter((id) => !isWorkspaceAdmin(roles.get(id))), actor.id);
      for (const userId of added) {
        await deps.invalidateAccess(userId);
        await deps.notifyAdded(userId, project, actor.name).catch(() => undefined);
      }
      return { added: added.length };
    },

    async remove(projectId: string, userId: string): Promise<void> {
      companyProject(await repo.project(projectId));
      await repo.remove(projectId, userId);
      await deps.invalidateAccess(userId);
    },

    /** Exactly what this member gets on this project, or null for their company role. */
    async adjust(projectId: string, userId: string, grants: Record<string, string[]> | null): Promise<void> {
      companyProject(await repo.project(projectId));
      const updated = await repo.setGrants(projectId, userId, grants === null ? null : validGrants(grants));
      if (!updated) throw new NotFoundError("Project member");
      await deps.invalidateAccess(userId);
    },
  };
}

export type ProjectMembersService = ReturnType<typeof projectMembersService>;
