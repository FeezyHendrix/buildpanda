import { createProjectBody, listTemplatesResponse, updateBudgetBody } from "./create-schemas.ts";
import type { FastifyPluginAsync } from "fastify";
import { currencyCodeSchema, type CurrencyCode } from "../../lib/currencies.ts";
import { config } from "../../config/index.ts";
import { generateId } from "../../lib/ids.ts";
import { sendFirstProjectEmail } from "../lifecycle/index.ts";
import { projectsRepository } from "./repository.ts";
import { projectsService } from "./service.ts";
import { PROJECT_TEMPLATES, toTemplateSummary } from "./templates.ts";
import {
  AI_UPDATE_CADENCES,
  PROJECT_TYPES,
  type CreateProjectInput,
  type ProjectSettings,
  type UpdateProjectBudgetInput,
  type UpdateProjectProfileInput,
  PROJECT_SORTS,
  type ProjectListQuery,
} from "./types.ts";

const day = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } as const;

const projectListQuery = {
  type: "object",
  additionalProperties: false,
  properties: {
    q: { type: "string", maxLength: 200 },
    createdFrom: day,
    createdTo: day,
    sort: { type: "string", enum: PROJECT_SORTS },
    page: { type: "integer", minimum: 1 },
    pageSize: { type: "integer", minimum: 1, maximum: 100 },
    invited: { type: "boolean" },
  },
} as const;


const updateCurrencyBody = {
  type: "object",
  required: ["currency"],
  additionalProperties: false,
  properties: {
    currency: currencyCodeSchema,
  },
} as const;

const settingsResponse = {
  type: "object",
  properties: {
    aiUpdateCadence: { type: "string", enum: [...AI_UPDATE_CADENCES] },
  },
} as const;

const profileResponse = {
  type: "object",
  properties: {
    name: { type: "string" },
    address: { type: "string" },
    startDate: { type: ["string", "null"] },
    completionDate: { type: ["string", "null"] },
    revisedCompletionDate: { type: ["string", "null"] },
    clientName: { type: ["string", "null"] },
    contractorEntity: { type: ["string", "null"] },
    projectType: { type: ["string", "null"], enum: [...PROJECT_TYPES, null] },
    workingDays: { type: "array", items: { type: "integer" } },
    holidays: { type: "array", items: { type: "string" } },
    aiUpdateCadence: { type: "string", enum: [...AI_UPDATE_CADENCES] },
  },
} as const;

const isoDateField = { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" } as const;

const patchSettingsBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    name: { type: "string", minLength: 1, maxLength: 200 },
    address: { type: "string", minLength: 1, maxLength: 300 },
    startDate: isoDateField,
    completionDate: isoDateField,
    revisedCompletionDate: isoDateField,
    clientName: { type: ["string", "null"], maxLength: 200 },
    contractorEntity: { type: ["string", "null"], maxLength: 200 },
    projectType: { type: ["string", "null"], enum: [...PROJECT_TYPES, null] },
    workingDays: {
      type: "array",
      maxItems: 7,
      items: { type: "integer", minimum: 0, maximum: 6 },
    },
    holidays: {
      type: "array",
      maxItems: 400,
      items: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
    aiUpdateCadence: { type: "string", enum: [...AI_UPDATE_CADENCES] },
  },
} as const;

const updateSettingsBody = {
  type: "object",
  required: ["aiUpdateCadence"],
  additionalProperties: false,
  properties: {
    aiUpdateCadence: { type: "string", enum: [...AI_UPDATE_CADENCES] },
  },
} as const;

const projectIdParams = {
  type: "object",
  properties: { id: { type: "string", minLength: 1 } },
  required: ["id"],
  additionalProperties: false,
} as const;


const projectRoutes: FastifyPluginAsync = async (fastify) => {
  const service = projectsService(projectsRepository(fastify.db));

  fastify.get(
    "/project-templates",
    { schema: { response: listTemplatesResponse } },
    async (request) => {
      request.requireAuth();
      return PROJECT_TEMPLATES.map(toTemplateSummary);
    },
  );

  // `page` (or any filter) switches the response from the plain array to
  // { items, total, page, pageSize }.
  fastify.get<{ Querystring: ProjectListQuery }>("/projects", { schema: { querystring: projectListQuery } }, async (request) => {
    const user = request.requireAuth();
    const activeOrg =
      request.activeOrganizationId !== null && request.orgRoles.has(request.activeOrganizationId)
        ? request.activeOrganizationId
        : null;
    const activeOrgRoles =
      activeOrg !== null
        ? new Map([[activeOrg, request.orgRoles.get(activeOrg)!]])
        : new Map<string, string>();
    const result = await service.listForUser(user.id, activeOrgRoles, request.query, { userId: user.id, orgRoles: activeOrgRoles, orgPermissions: request.orgPermissions, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, projectMemberships: request.projectMemberships }, [...request.orgRoles.keys()]);
    // `invited` widens the list without asking for paging, so it keeps the plain array.
    const { invited: _invited, ...filters } = request.query;
    return Object.values(filters).some((v) => v !== undefined) ? result : result.items;
  });

  fastify.post<{ Body: CreateProjectInput }>(
    "/projects",
    { schema: { body: createProjectBody } },
    async (request, reply) => {
      const user = request.requireAuth();
      const activeOrg = request.activeOrganizationId;
      const organizationId =
        activeOrg !== null && request.orgRoles.has(activeOrg) ? activeOrg : null;
      // Org projects require create permission; personal projects allow any authenticated user
      if (organizationId !== null) {
        request.requireOrgPermission("project", "create");
      }

      if (organizationId === null && config.consulting.orgId) {
        const owner = await fastify.db("user")
          .where({ id: user.id })
          .first<{ accountType: string | null }>();
        if (owner?.accountType === "project_owner") {
          const project = await service.create(request.body, null, config.consulting.orgId, user.id);
          await fastify.db("project_participants").insert({
            id: generateId("pp"),
            project_id: project.id,
            user_id: user.id,
            email: user.email.toLowerCase(),
            role: "client",
            status: "active",
            invited_by_id: user.id,
          });
          await fastify.accessCache.invalidate(user.id);
          return reply.status(201).send(project);
        }
      }

      const project = await service.create(request.body, user.id, organizationId);
      void sendFirstProjectEmail(fastify.db, user.id).catch(() => undefined);
      return reply.status(201).send(project);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id",
    { schema: { params: projectIdParams } },
    async (request) => {
      const user = request.requireAuth();
      await request.requireProjectPermission(request.params.id, "project", "view");
      return service.getByIdForUser(request.params.id, {
        userId: user.id,
        orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
        projectRoles: request.projectRoles,
      });
    },
  );

  fastify.patch<{ Params: { id: string }; Body: UpdateProjectBudgetInput }>(
    "/projects/:id/budget",
    { schema: { params: projectIdParams, body: updateBudgetBody } },
    async (request) => {
      const user = request.requireAuth();
      return service.updateBudgetForUser(request.params.id, request.body, {
        userId: user.id,
        orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
      });
    },
  );

  fastify.patch<{ Params: { id: string }; Body: { currency: CurrencyCode } }>(
    "/projects/:id/currency",
    { schema: { params: projectIdParams, body: updateCurrencyBody } },
    async (request) => {
      const user = request.requireAuth();
      return service.updateCurrencyForUser(request.params.id, request.body.currency, {
        userId: user.id,
        orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
      });
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/settings",
    { schema: { params: projectIdParams, response: { 200: profileResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "project", "view");
      return service.getProfile(project.id);
    },
  );

  // PATCH because a settings page saves one card at a time; PUT stays for the
  // cadence-only callers that predate the project record.
  fastify.patch<{ Params: { id: string }; Body: UpdateProjectProfileInput }>(
    "/projects/:id/settings",
    {
      schema: {
        params: projectIdParams,
        body: patchSettingsBody,
        response: { 200: profileResponse },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "project", "update");
      return service.updateProfile(project.id, request.body);
    },
  );

  fastify.put<{ Params: { id: string }; Body: ProjectSettings }>(
    "/projects/:id/settings",
    {
      schema: {
        params: projectIdParams,
        body: updateSettingsBody,
        response: { 200: settingsResponse },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "project", "update");
      await service.updateSettings(project.id, request.body);
      return { aiUpdateCadence: request.body.aiUpdateCadence };
    },
  );

  fastify.delete<{ Params: { id: string } }>(
    "/projects/:id",
    { schema: { params: projectIdParams } },
    async (request, reply) => {
      const user = request.requireAuth();
      await service.deleteForUser(request.params.id, {
        userId: user.id,
        orgRoles: request.orgRoles, projectMemberships: request.projectMemberships,
      });
      return reply.status(204).send();
    },
  );
};

export default projectRoutes;
