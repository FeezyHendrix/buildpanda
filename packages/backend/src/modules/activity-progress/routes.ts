import type { FastifyPluginAsync } from "fastify";
import { PROGRESS_METHODS, PROGRESS_SOURCES, type ProgressMethod } from "./types.ts";
import { buildActivityProgress } from "./wiring.ts";

const projectParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string" } },
  additionalProperties: false,
} as const;

const activityParams = {
  type: "object",
  required: ["id", "activityId"],
  properties: { id: { type: "string" }, activityId: { type: "string" } },
  additionalProperties: false,
} as const;

const eventSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    activityId: { type: "string" },
    activityName: { type: ["string", "null"] },
    source: { type: "string", enum: PROGRESS_SOURCES },
    percentBefore: { type: "number" },
    percentAfter: { type: "number" },
    quantityDone: { type: ["number", "null"] },
    logDate: { type: ["string", "null"] },
    evidence: { type: ["string", "null"] },
    actorName: { type: ["string", "null"] },
    createdAt: { type: "string" },
  },
} as const;

const viewSchema = {
  type: "object",
  properties: {
    method: { type: "string", enum: PROGRESS_METHODS },
    updatedAt: { type: ["string", "null"] },
    updatedByName: { type: ["string", "null"] },
    events: { type: "array", items: eventSchema },
  },
} as const;

const activityProgressRoutes: FastifyPluginAsync = async (fastify) => {
  const service = buildActivityProgress(fastify.db);

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/activity-progress",
    { schema: { params: projectParams, response: { 200: viewSchema } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "view");
      return service.view(project.id);
    },
  );

  fastify.put<{ Params: { id: string }; Body: { method: ProgressMethod } }>(
    "/projects/:id/activity-progress",
    {
      schema: {
        params: projectParams,
        body: { type: "object", required: ["method"], additionalProperties: false, properties: { method: { type: "string", enum: PROGRESS_METHODS } } },
        response: { 200: viewSchema },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "manage");
      return service.setMethod(project.id, request.body.method, request.requireAuth().id);
    },
  );

  fastify.get<{ Params: { id: string; activityId: string } }>(
    "/projects/:id/activities/:activityId/progress-history",
    { schema: { params: activityParams, response: { 200: { type: "array", items: eventSchema } } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "view");
      return service.history(project.id, request.params.activityId);
    },
  );
};

export default activityProgressRoutes;
