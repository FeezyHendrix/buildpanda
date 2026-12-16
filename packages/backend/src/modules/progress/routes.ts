import type { FastifyPluginAsync } from "fastify";
import { buildProgressService } from "./wiring.ts";
import { PROGRESS_BASES } from "./types.ts";

const nullableInt = { type: ["integer", "null"] } as const;

const getSchema = {
  params: { type: "object", required: ["id"], properties: { id: { type: "string", minLength: 1 } }, additionalProperties: false },
  querystring: { type: "object", properties: { buildingId: { type: "string", minLength: 1 } }, additionalProperties: false },
  response: {
    200: {
      type: "object",
      properties: {
        percent: { type: "integer" },
        basis: { type: "string", enum: PROGRESS_BASES },
        stageCount: { type: "integer" },
        plannedPercent: nullableInt,
        varianceFromPlan: nullableInt,
        lastMonth: {
          type: ["object", "null"],
          properties: { percent: { type: "integer" }, recordedOn: { type: "string" } },
        },
        changeSinceLastMonth: nullableInt,
      },
    },
  },
} as const;

const progressRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { id: string }; Querystring: { buildingId?: string } }>(
    "/projects/:id/progress",
    { schema: getSchema },
    async (request) => {
      // the same permission as the stages it is worked out from
      const project = await request.requireProjectPermission(request.params.id, "stages", "view");
      return buildProgressService(app.db).get(project.id, request.query.buildingId);
    },
  );
};

export default progressRoutes;
