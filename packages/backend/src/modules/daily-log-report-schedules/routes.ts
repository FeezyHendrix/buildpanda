import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { assertCanManageOrgReference } from "../../lib/authorization.ts";
import { deliveryResponse, projectParams, saveBody, viewResponse } from "./schemas.ts";
import type { SaveScheduleInput } from "./types.ts";
import { buildReportSchedule } from "./wiring.ts";

const reportScheduleRoutes: FastifyPluginAsync = async (fastify) => {
  const { schedules, deliveries } = buildReportSchedule(fastify.db, fastify.log, fastify.queue);

  // Who logs and who receives the report is the company's call, the same rule
  // that governs the log templates. Reading needs it too: the schedule lists
  // workspace members' and outside recipients' email addresses.
  async function requireManager(request: FastifyRequest, projectId: string) {
    const user = request.requireAuth();
    const project = await request.requireProjectPermission(projectId, "dailyLog", "report");
    assertCanManageOrgReference(
      { ownerId: project.owner_id, organizationId: project.organization_id },
      { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships },
    );
    return { user, project };
  }

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/daily-log-report-schedule",
    { schema: { params: projectParams, response: { 200: viewResponse } } },
    async (request) => {
      const { project } = await requireManager(request, request.params.id);
      return schedules.view(project.id);
    },
  );

  fastify.put<{ Params: { id: string }; Body: SaveScheduleInput }>(
    "/projects/:id/daily-log-report-schedule",
    { schema: { params: projectParams, body: saveBody, response: { 200: viewResponse } } },
    async (request) => {
      const { user, project } = await requireManager(request, request.params.id);
      return schedules.save(project.id, request.body, user.id);
    },
  );

  fastify.post<{ Params: { id: string } }>(
    "/projects/:id/daily-log-report-schedule/send",
    {
      schema: { params: projectParams, response: { 200: deliveryResponse } },
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    },
    async (request) => {
      const { user, project } = await requireManager(request, request.params.id);
      return deliveries.sendNow(project.id, { id: user.id, name: user.name ?? null });
    },
  );
};

export default reportScheduleRoutes;
