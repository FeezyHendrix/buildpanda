import { canRequestProjectPermission } from "../../lib/authorization.ts";
import { expenseReaderId } from "../transactions/access.ts";
import type { FastifyPluginAsync } from "fastify";
import { reportingService } from "./service.ts";

const projectIdParams = {
  type: "object",
  properties: { id: { type: "string", minLength: 1 } },
  required: ["id"],
  additionalProperties: false,
} as const;

const reportingRoutes: FastifyPluginAsync = async (fastify) => {

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/reporting/snapshot",
    { schema: { params: projectIdParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "project", "view");
      reply.header("cache-control", "no-store");
      return reportingService(fastify.db, { can: (resource, action) => canRequestProjectPermission(request, project, resource, action), expenseReaderId: expenseReaderId(request, project), taskReaderId: canRequestProjectPermission(request, project, "tasks", "viewAll") ? undefined : request.requireAuth().id }).buildSnapshot(project.id);
    },
  );
};

export default reportingRoutes;
