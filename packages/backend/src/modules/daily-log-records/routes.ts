import type { FastifyPluginAsync } from "fastify";
import { dailyLogEntryVoidActor } from "../daily-logs/access.ts";
import { ESCALATION_PRIORITIES, ESCALATION_STATUSES, type EscalationStatus } from "./types.ts";
import { buildDailyLogRecords } from "./wiring.ts";

const projectParams = { type: "object", required: ["id"], additionalProperties: false, properties: { id: { type: "string", minLength: 1 } } } as const;
const escalationParams = {
  type: "object", required: ["id", "escalationId"], additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 }, escalationId: { type: "string", minLength: 1 } },
} as const;
const nullableString = { type: ["string", "null"] } as const;
export const escalationSchema = {
  type: "object",
  properties: {
    id: { type: "string" }, entryId: { type: "string" }, logDate: { type: "string" }, title: { type: "string" },
    details: nullableString, priority: { type: "string", enum: ESCALATION_PRIORITIES },
    escalatedToId: nullableString, escalatedToName: nullableString, raisedById: nullableString, raisedByName: { type: "string" },
    status: { type: "string", enum: ESCALATION_STATUSES }, resolution: nullableString, resolvedByName: nullableString,
    resolvedAt: nullableString, createdAt: { type: "string" },
  },
} as const;
const personSchema = { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } } as const;

const dailyLogRecordsRoutes: FastifyPluginAsync = async (fastify) => {
  const service = buildDailyLogRecords(fastify.db, fastify.queue);

  fastify.get<{ Params: { id: string }; Querystring: { status?: EscalationStatus } }>(
    "/projects/:id/daily-log-escalations",
    {
      schema: {
        params: projectParams,
        querystring: { type: "object", additionalProperties: false, properties: { status: { type: "string", enum: ESCALATION_STATUSES } } },
        response: { 200: { type: "array", items: escalationSchema } },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "dailyLog", "view");
      return service.list(project.id, request.query.status);
    },
  );

  // Who the writer may send an escalation to: anyone who can read the log.
  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/daily-log-escalations/recipients",
    { schema: { params: projectParams, response: { 200: { type: "array", items: personSchema } } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "dailyLog", "create");
      return service.recipients(project.id);
    },
  );

  fastify.post<{ Params: { id: string; escalationId: string }; Body: { resolution: string } }>(
    "/projects/:id/daily-log-escalations/:escalationId/resolve",
    {
      schema: {
        params: escalationParams,
        body: { type: "object", required: ["resolution"], additionalProperties: false, properties: { resolution: { type: "string", minLength: 1, maxLength: 4000 } } },
        response: { 200: escalationSchema },
      },
    },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "dailyLog", "view");
      const user = request.requireAuth();
      return service.resolve(project.id, request.params.escalationId, request.body.resolution,
        dailyLogEntryVoidActor(request, project, user), project.name);
    },
  );
};

export default dailyLogRecordsRoutes;
