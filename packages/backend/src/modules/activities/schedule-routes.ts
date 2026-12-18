import type { FastifyPluginAsync } from "fastify";
import { DEFAULT_CALENDAR } from "../../lib/working-days.ts";
import { projectIdParams } from "./route-schemas.ts";
import { scheduleView } from "./scheduler.ts";
import { buildActivityServices } from "./wiring.ts";

const dateOrNull = { type: ["string", "null"] } as const;
const scheduleResponse = {
  type: "object",
  properties: {
    projectStart: dateOrNull,
    projectFinish: dateOrNull,
    calendar: {
      type: "object",
      properties: { workingDays: { type: "array", items: { type: "integer" } }, holidays: { type: "array", items: { type: "string" } } },
    },
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" }, earlyStart: { type: "string" }, earlyFinish: { type: "string" }, lateStart: { type: "string" },
          lateFinish: { type: "string" }, totalFloat: { type: "integer" }, freeFloat: { type: "integer" }, critical: { type: "boolean" },
          // What placed the start: a link, a constraint date, work begun, a manual date, or the programme start.
          driver: {
            type: "object",
            properties: {
              kind: { type: "string" }, predecessorId: { type: "string" }, type: { type: "string" }, lag: { type: "integer" }, date: { type: "string" },
            },
          },
        },
      },
    },
    outOfStep: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" }, name: { type: "string" }, plannedStartAt: { type: "string" }, plannedEndAt: { type: "string" },
          start: { type: "string" }, finish: { type: "string" },
        },
      },
    },
    problems: {
      type: "array",
      items: { type: "object", properties: { activityId: { type: "string" }, kind: { type: "string" }, message: { type: "string" } } },
    },
  },
} as const;

/** The programme as a schedule: critical path, float, and the activities whose dates no longer follow their links. */
const scheduleRoutes: FastifyPluginAsync = async (fastify) => {
  const { scheduler } = buildActivityServices(fastify.db, fastify.queue);

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/programme/schedule",
    { schema: { params: projectIdParams, response: { 200: scheduleResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "view");
      return scheduleView(await scheduler.compute(project.id), DEFAULT_CALENDAR);
    },
  );

  fastify.post<{ Params: { id: string } }>(
    "/projects/:id/programme/reschedule",
    { schema: { params: projectIdParams, response: { 200: { type: "object", properties: { moved: { type: "integer" } } } } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "schedule", "manage");
      const user = request.requireAuth();
      const moves = await scheduler.reschedule(project.id, { actorId: user.id, summary: `${user.name} rescheduled the programme from its links` });
      return { moved: moves.length };
    },
  );
};

export default scheduleRoutes;
