import type { FastifyInstance } from "fastify";
import { canProjectPermission } from "../../lib/authorization.ts";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";
import type { ProjectRow } from "../projects/types.ts";
import { NotFoundError } from "../../lib/errors.ts";
import { invoicesRepository } from "./repository.ts";
export function canReadInvoiceCosts(request: AuthorizationRequest, project: ProjectRow) {
  return canProjectPermission({ id: project.id, ownerId: project.owner_id, organizationId: project.organization_id }, { ...request, userId: request.requireAuth().id }, "finances", "viewCosts");
}
export function invoiceAccessHook(app: FastifyInstance) {
  app.addHook("preHandler", async (request) => {
    const params = request.params as { id?: string; invoiceId?: string } | undefined;
    if (!params?.id || !params.invoiceId) return;
    const project = await request.requireProjectPermission(params.id, "finances", "view");
    const invoice = await invoicesRepository(app.db).findById(params.invoiceId);
    if (!invoice || invoice.project_id !== project.id) throw new NotFoundError("Invoice");
    if (invoice.direction === "payable") await request.requireProjectPermission(project.id, "finances", "viewCosts");
  });
}
