import type { FastifyPluginAsync } from "fastify";
import { raiseDelayBody } from "../activities/route-schemas.ts";
import type { RaiseDelayInput } from "../activities/types.ts";
import { POSSIBLE_DELAY_STATUSES, type PossibleDelayStatus } from "./types.ts";
import { buildPossibleDelays } from "./wiring.ts";

const projectParams = { type: "object", required: ["id"], additionalProperties: false, properties: { id: { type: "string", minLength: 1 } } } as const;
const itemParams = {
  type: "object", required: ["id", "possibleDelayId"], additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 }, possibleDelayId: { type: "string", minLength: 1 } },
} as const;
const nullableString = { type: ["string", "null"] } as const;
export const possibleDelaySchema = {
  type: "object",
  properties: {
    id: { type: "string" }, activityId: { type: "string" }, activityName: { type: "string" }, entryId: { type: "string" },
    writtenBy: nullableString, logDate: { type: "string" }, reasonCode: { type: "string" }, reasonName: { type: "string" },
    summary: { type: "string" }, evidence: { type: "string" }, daysLost: { type: ["integer", "null"] },
    status: { type: "string", enum: POSSIBLE_DELAY_STATUSES }, delayId: nullableString, decidedByName: nullableString,
    decidedAt: nullableString, createdAt: { type: "string" },
  },
} as const;

/** Delays Panda AI read in the daily logs, waiting for a schedule manager's decision. */
const possibleDelaysRoutes: FastifyPluginAsync = async (fastify) => {
  const service = buildPossibleDelays(fastify.db, fastify.queue);

  fastify.get<{ Params: { id: string }; Querystring: { status?: PossibleDelayStatus } }>(
    "/projects/:id/possible-delays",
    {
      schema: {
        params: projectParams,
        querystring: { type: "object", additionalProperties: false, properties: { status: { type: "string", enum: POSSIBLE_DELAY_STATUSES } } },
        response: { 200: { type: "array", items: possibleDelaySchema } },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "view");
      return service.list(project.id, request.query.status);
    },
  );

  fastify.post<{ Params: { id: string; possibleDelayId: string }; Body: RaiseDelayInput }>(
    "/projects/:id/possible-delays/:possibleDelayId/confirm",
    { schema: { params: itemParams, body: raiseDelayBody, response: { 200: possibleDelaySchema } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "manage");
      const user = request.requireAuth();
      return service.confirm(project.id, request.params.possibleDelayId, request.body, { id: user.id, name: user.name });
    },
  );

  fastify.post<{ Params: { id: string; possibleDelayId: string } }>(
    "/projects/:id/possible-delays/:possibleDelayId/dismiss",
    { schema: { params: itemParams, response: { 200: possibleDelaySchema } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "manage");
      const user = request.requireAuth();
      return service.dismiss(project.id, request.params.possibleDelayId, { id: user.id, name: user.name });
    },
  );
};

export default possibleDelaysRoutes;
