import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { grantableCatalog, isWorkspaceAdmin } from "../../lib/authorization.ts";
import { statement } from "../../lib/permissions.ts";
import type { ProjectMembersRepository } from "./repository.ts";
import type { MemberAccess, MemberCandidate, MemberProject, MembersDeps, ProjectMember } from "./types.ts";

/** Opening a project reads the project and the caller's own access, which needs team view; an adjustment never takes these away. */
const ALWAYS_KEPT: Record<string, string[]> = { project: ["view"], participants: ["view"] };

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

/** Only what a project grant can hold; company surfaces such as leads are not per project. */
function projectScoped(map: Record<string, string[]>): Record<string, string[]> {
  const catalog = grantableCatalog();
  const out: Record<string, string[]> = {};
  for (const [resource, actions] of Object.entries(map)) {
    const allowed = (catalog[resource] ?? []).filter((a) => actions.includes(a));
    if (allowed.length > 0) out[resource] = allowed;
  }
  return out;
}

function withKept(grants: Record<string, string[]>): Record<string, string[]> {
  const out = { ...grants };
  for (const [resource, actions] of Object.entries(ALWAYS_KEPT)) out[resource] = [...new Set([...(out[resource] ?? []), ...actions])];
  return out;
}

function sameAccess(a: Record<string, string[]>, b: Record<string, string[]>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const left = [...(a[key] ?? [])].sort().join(",");
    if (left !== [...(b[key] ?? [])].sort().join(",")) return false;
  }
  return true;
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

    async remove(projectId: string, userId: string, actor: { id: string; name: string }): Promise<void> {
      const project = companyProject(await repo.project(projectId));
      const removed = await repo.remove(projectId, userId);
      await deps.invalidateAccess(userId);
      if (removed && userId !== actor.id) await deps.notifyRemoved(userId, project, actor.name).catch(() => undefined);
    },

    /** Where the access editor starts: their adjustment if they have one, and what their company role gives. */
    async access(projectId: string, userId: string): Promise<MemberAccess> {
      const project = companyProject(await repo.project(projectId));
      const row = await repo.member(project.id, userId);
      if (!row) throw new NotFoundError("Project member");
      return {
        userId: row.user_id,
        name: row.name?.trim() || row.email,
        email: row.email,
        workspaceRole: row.role ?? "member",
        grants: row.grants,
        rolePermissions: withKept(projectScoped(await deps.rolePermissions(userId, project.organization_id))),
      };
    },

    /**
     * Exactly what this member gets on this project, or null for their company
     * role. A set that matches their role is stored as null, so they keep
     * following the role when it changes.
     */
    async adjust(projectId: string, userId: string, grants: Record<string, string[]> | null, actor: { id: string; name: string }): Promise<void> {
      const project = companyProject(await repo.project(projectId));
      let stored: Record<string, string[]> | null = null;
      if (grants !== null) {
        const chosen = withKept(validGrants(grants));
        const role = withKept(projectScoped(await deps.rolePermissions(userId, project.organization_id)));
        stored = sameAccess(chosen, role) ? null : chosen;
      }
      const updated = await repo.setGrants(project.id, userId, stored);
      if (!updated) throw new NotFoundError("Project member");
      await deps.invalidateAccess(userId);
      if (userId !== actor.id) await deps.notifyAccessChanged(userId, project, actor.name).catch(() => undefined);
    },
  };
}

export type ProjectMembersService = ReturnType<typeof projectMembersService>;
