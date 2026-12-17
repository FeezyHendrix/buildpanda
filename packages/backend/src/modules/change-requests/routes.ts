import { buildChangeServices } from "./wiring.ts";
import { FINANCE_IMAGE_TYPES, requireFileAttachments } from "../files/access.ts";
import { fileAccessRepository } from "../files/access-repository.ts";
import { filesRepository } from "../files/repository.ts";
import { projectIdParams, crParams, listQuery, createBody, budgetLinksBody, updateBody, actionParams, actionBody, commentBody, summaryResponse } from "./route-schemas.ts";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { canProjectPermission } from "../../lib/authorization.ts";
import {
  type AddChangeCommentInput,
  type ChangeAction,
  type ChangeActionInput,
  type ChangeRequestListQuery,
  type CreateChangeRequestInput,
  type UpdateChangeRequestInput,
} from "./types.ts";
/**
 * Does this caller hold the separate approval grant? Being able to raise and
 * price a change is not the same as being able to decide one.
 */
function holdsApproval(
  request: FastifyRequest,
  project: { id: string; owner_id: string | null; organization_id: string | null },
): boolean {
  return canProjectPermission(
    { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
    {
      userId: request.user!.id,
      orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
      orgPermissions: request.orgPermissions,
      projectRoles: request.projectRoles,
      projectSectionPermissions: request.projectSectionPermissions,
      projectGrants: request.projectGrants,
    },
    "change-requests",
    "approve",
  );
}

const changeRequestRoutes: FastifyPluginAsync = async (fastify) => {
  const { service, actions, repository } = buildChangeServices(fastify.db, fastify.queue);

  // Declared before the :changeId routes so "summary" is never read as an id.
  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/change-requests/summary",
    { schema: { params: projectIdParams, response: summaryResponse } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "view");
      return service.summary(project.id);
    },
  );

  fastify.get<{ Params: { id: string }; Querystring: ChangeRequestListQuery }>(
    "/projects/:id/change-requests",
    { schema: { params: projectIdParams, querystring: listQuery } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "view");
      const { status: _status, ...rest } = request.query;
      const result = await service.list(project.id, request.query);
      return Object.values(rest).some((v) => v !== undefined) ? result : result.items;
    },
  );

  // "Send for approval" creates and submits in one request. shortcut: two
  // writes with a compensating delete rather than one transaction; fold the
  // submit into the create transaction if a half-sent draft ever survives.
  fastify.post<{ Params: { id: string }; Body: CreateChangeRequestInput & { submit?: boolean } }>(
    "/projects/:id/change-requests",
    { schema: { params: projectIdParams, body: createBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "manage");
      const user = request.requireAuth();
      const { submit, ...input } = request.body;
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db), FINANCE_IMAGE_TYPES);
      const created = await service.create(project.id, input, user.id);
      if (!submit) return reply.status(201).send(created);
      try {
        await actions.run(project.id, created.id, "submit", {}, { id: user.id, name: user.name, holdsApproval: holdsApproval(request, project) });
      } catch (error) {
        await service.remove(project.id, created.id).catch(() => undefined);
        throw error;
      }
      return reply.status(201).send(await service.get(project.id, created.id));
    },
  );

  fastify.get<{ Params: { id: string; changeId: string } }>(
    "/projects/:id/change-requests/:changeId",
    { schema: { params: crParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "view");
      return service.get(project.id, request.params.changeId);
    },
  );

  fastify.patch<{ Params: { id: string; changeId: string }; Body: UpdateChangeRequestInput }>(
    "/projects/:id/change-requests/:changeId",
    { schema: { params: crParams, body: updateBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "manage");
      const user = request.requireAuth();
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db), FINANCE_IMAGE_TYPES);
      return service.update(project.id, request.params.changeId, request.body, user.id);
    },
  );

  /**
   * The only way the ladder is walked. Each action is a decision with an actor,
   * a timestamp and — for a rejection — a reason, so the register reads as the
   * negotiation it records rather than as a status someone typed.
   */
  fastify.post<{
    Params: { id: string; changeId: string; action: ChangeAction };
    Body: ChangeActionInput;
  }>(
    "/projects/:id/change-requests/:changeId/:action",
    { schema: { params: actionParams, body: actionBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "manage");
      const user = request.requireAuth();
      await actions.run(project.id, request.params.changeId, request.params.action, request.body, {
        id: user.id,
        name: user.name,
        // Everyone reaching this route holds change-requests:manage, which IS
        // the approval grant; the self-decision guard only bites when a future
        // preset separates proposing from deciding.
        holdsApproval: holdsApproval(request, project),
      });
      return service.get(project.id, request.params.changeId);
    },
  );

  fastify.delete<{ Params: { id: string; changeId: string } }>(
    "/projects/:id/change-requests/:changeId",
    { schema: { params: crParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "manage");
      await actions.assertRemovable(
        project.id,
        request.params.changeId,
        await repository.countReferencingRfis(request.params.changeId),
      );
      await service.remove(project.id, request.params.changeId);
      return reply.status(204).send();
    },
  );

  fastify.post<{ Params: { id: string; changeId: string }; Body: AddChangeCommentInput }>(
    "/projects/:id/change-requests/:changeId/comments",
    { schema: { params: crParams, body: commentBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "comments", "post");
      const user = request.requireAuth();
      await request.requireProjectPermission(project.id, "change-requests", "view");
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db), FINANCE_IMAGE_TYPES);
      const comment = await service.addComment(project.id, request.params.changeId, request.body.body, {
        id: user.id,
        name: user.name,
      }, request.body);
      return reply.status(201).send(comment);
    },
  );

  fastify.get<{ Params: { id: string; changeId: string } }>(
    "/projects/:id/change-requests/:changeId/budget-links",
    { schema: { params: crParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "view");
      return service.getBudgetLinks(project.id, request.params.changeId);
    },
  );

  fastify.put<{
    Params: { id: string; changeId: string };
    Body: { links: { budgetCategoryId: string; amount: number; committed?: boolean }[] };
  }>(
    "/projects/:id/change-requests/:changeId/budget-links",
    { schema: { params: crParams, body: budgetLinksBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "change-requests", "manage");
      return service.setBudgetLinks(
        project.id,
        request.params.changeId,
        request.body.links.map((l) => ({
          budgetCategoryId: l.budgetCategoryId,
          amount: l.amount,
          committed: l.committed ?? false,
        })),
      );
    },
  );
};

export default changeRequestRoutes;
