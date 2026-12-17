import type { FastifyPluginAsync } from "fastify";
import { ForbiddenError } from "../../lib/errors.ts";
import { isWorkspaceAdmin } from "../../lib/authorization.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { projectMembersRepository } from "./repository.ts";
import { projectMembersService } from "./service.ts";

const projectParams = { type: "object", required: ["id"], properties: { id: { type: "string" } }, additionalProperties: false } as const;
const memberParams = {
  type: "object", required: ["id", "userId"], additionalProperties: false,
  properties: { id: { type: "string" }, userId: { type: "string" } },
} as const;
const personSchema = {
  type: "object",
  properties: { userId: { type: "string" }, name: { type: "string" }, email: { type: "string" }, workspaceRole: { type: "string" } },
} as const;

const projectMembersRoutes: FastifyPluginAsync = async (fastify) => {
  const notifications = notificationsService(notificationsRepository(fastify.db), fastify.queue);
  const service = projectMembersService(projectMembersRepository(fastify.db), {
    invalidateAccess: (userId) => fastify.accessCache.invalidate(userId),
    notifyAdded: (userId, project, actorName) =>
      notifications.notify(userId, "team_member_added", {
        title: `${actorName} added you to ${project.name}`,
        body: "You can now open the project and work on it with what your role allows.",
        projectId: project.id,
        ctaUrl: `/project/${project.id}/overview`,
      }),
  });

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/members/candidates",
    { schema: { params: projectParams, response: { 200: { type: "array", items: personSchema } } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "participants", "manage");
      return service.candidates(project.id);
    },
  );

  fastify.post<{ Params: { id: string }; Body: { userIds: string[] } }>(
    "/projects/:id/members",
    {
      schema: {
        params: projectParams,
        body: {
          type: "object", required: ["userIds"], additionalProperties: false,
          properties: { userIds: { type: "array", minItems: 1, maxItems: 100, items: { type: "string", minLength: 1, maxLength: 100 } } },
        },
        response: { 200: { type: "object", properties: { added: { type: "integer" } } } },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "participants", "manage");
      const user = request.requireAuth();
      return service.add(project.id, request.body.userIds, { id: user.id, name: user.name });
    },
  );

  fastify.delete<{ Params: { id: string; userId: string } }>(
    "/projects/:id/members/:userId",
    { schema: { params: memberParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "participants", "manage");
      await service.remove(project.id, request.params.userId);
      return { ok: true };
    },
  );

  // Changing what one person can do on one project is the company's call: owner or admin only.
  fastify.patch<{ Params: { id: string; userId: string }; Body: { grants: Record<string, string[]> | null } }>(
    "/projects/:id/members/:userId",
    {
      schema: {
        params: memberParams,
        body: {
          type: "object", required: ["grants"], additionalProperties: false,
          properties: { grants: { type: ["object", "null"], additionalProperties: { type: "array", items: { type: "string" } } } },
        },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "participants", "manage");
      if (!project.organization_id || !isWorkspaceAdmin(request.orgRoles.get(project.organization_id))) {
        throw new ForbiddenError("Only a company owner or admin can change what someone can do on a project.");
      }
      await service.adjust(project.id, request.params.userId, request.body.grants);
      return { ok: true };
    },
  );
};

export default projectMembersRoutes;
