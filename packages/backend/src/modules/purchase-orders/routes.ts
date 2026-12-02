import { registerQuery, registerResult, pagedRegisterSchema, type RegisterQuery } from "../../lib/register.ts";
import { csv } from "../../lib/csv.ts";
import { FINANCE_IMAGE_TYPES, requireFileAttachments } from "../files/access.ts";
import { fileAccessRepository } from "../files/access-repository.ts";
import { filesRepository } from "../files/repository.ts";
import { filesService } from "../files/service.ts";
import type { FastifyPluginAsync } from "fastify";
import { assertProjectPermission } from "../../lib/authorization.ts";
import { idParams as projectIdParams } from "../../lib/schemas.ts";
import { stagesRepository } from "../stages/repository.ts";
import { materialsEquipmentRepository } from "../materials-equipment/repository.ts";
import { materialsEquipmentService } from "../materials-equipment/service.ts";
import { purchaseOrdersRepository } from "./repository.ts";
import { purchaseOrdersService } from "./service.ts";
import {
  cancelBody,
  createPurchaseOrderBody,
  editPurchaseOrderBody,
  issueBody,
  materialOrderParams,
  purchaseOrderParams,
  purchaseOrderResponse,
  raiseFromOrderBody,
  receiveBody,
} from "./schemas.ts";
import type {
  CancelPurchaseOrderInput,
  CreatePurchaseOrderInput,
  EditPurchaseOrderInput,
  IssuePurchaseOrderInput,
  RaiseFromMaterialOrderInput,
  ReceivePurchaseOrderInput,
} from "./types.ts";

const purchaseOrderRoutes: FastifyPluginAsync = async (fastify) => {
  const stages = stagesRepository(fastify.db);
  const materials = materialsEquipmentService(materialsEquipmentRepository(fastify.db));
  const service = purchaseOrdersService(purchaseOrdersRepository(fastify.db), {
    files: filesService(filesRepository(fastify.db)),
    stageBelongsToProject: async (projectId, stageId) =>
      (await stages.findById(stageId))?.project_id === projectId,
  });

  fastify.get<{ Params: { id: string }; Querystring: RegisterQuery }>(
    "/projects/:id/purchase-orders",
    {
      schema: {
        params: projectIdParams, querystring: registerQuery,
        response: { 200: pagedRegisterSchema(purchaseOrderResponse) },
      },
    },
    async (request) => {
      // Committed vendor spend is the contractor's own cost position.
      const project = await request.requireProjectPermission(request.params.id, "finances", "viewCosts");
      return registerResult(await service.listByProject(project.id), request.query, (row) => `${row.poNumber} ${row.vendorName} ${row.stageName ?? ""}`, (row) => row.expectedDate, (row) => row.status);
    },
  );

  fastify.get<{ Params: { id: string }; Querystring: RegisterQuery }>("/projects/:id/purchase-orders/export.csv", { schema: { params: projectIdParams, querystring: registerQuery } }, async (request, reply) => {
    const project = await request.requireProjectPermission(request.params.id, "finances", "viewCosts");
    await request.requireProjectPermission(project.id, "finances", "manage");
    const rows = registerResult(await service.listByProject(project.id), { ...request.query, page: undefined }, (row) => `${row.poNumber} ${row.vendorName} ${row.stageName ?? ""}`, (row) => row.expectedDate, (row) => row.status);
    if (!Array.isArray(rows)) throw new Error("Export cannot be paged");
    return reply.type("text/csv").header("Content-Disposition", 'attachment; filename="purchase-orders.csv"').send(csv([["PO", "Vendor", "Status", "Stage", "Expected", "Value", "Received"], ...rows.map((row) => [row.poNumber, row.vendorName, row.status, row.stageName, row.expectedDate, row.total, row.receivedTotal])]));
  });

  fastify.post<{ Params: { id: string }; Body: CreatePurchaseOrderInput }>(
    "/projects/:id/purchase-orders",
    { schema: { params: projectIdParams, body: createPurchaseOrderBody, response: { 201: purchaseOrderResponse } } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db));
      await requireFileAttachments(request, project.id, request.body.items.flatMap((item) => item.imageFileIds ?? []), filesRepository(fastify.db), fileAccessRepository(fastify.db), FINANCE_IMAGE_TYPES);
      const purchaseOrder = await service.create(project.id, request.body);
      return reply.status(201).send(purchaseOrder);
    },
  );

  // Raising a PO from an approved material request is the link the two records
  // were missing: the PO carries the request's supplier, quantity and stage.
  fastify.post<{ Params: { id: string; orderId: string }; Body: RaiseFromMaterialOrderInput }>(
    "/projects/:id/materials/orders/:orderId/purchase-order",
    { schema: { params: materialOrderParams, body: raiseFromOrderBody, response: { 201: purchaseOrderResponse } } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const order = await materials.getMaterialOrder(project.id, request.params.orderId);
      const purchaseOrder = await service.createFromMaterialOrder(
        project.id,
        {
          id: order.id,
          title: order.title,
          materialName: order.materialName,
          quantity: order.quantity,
          unit: order.unit,
          unitRate: order.unitRate,
          estimatedCost: order.estimatedCost,
          supplier: order.supplier,
          supplierId: order.supplierId,
          phaseId: order.phaseId,
          expectedDeliveryAt: order.expectedDeliveryAt,
          neededBy: order.neededBy,
        },
        request.body ?? {},
      );
      return reply.status(201).send(purchaseOrder);
    },
  );

  fastify.put<{ Params: { id: string; purchaseOrderId: string }; Body: EditPurchaseOrderInput }>(
    "/projects/:id/purchase-orders/:purchaseOrderId",
    { schema: { params: purchaseOrderParams, body: editPurchaseOrderBody, response: { 200: purchaseOrderResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db));
      await requireFileAttachments(request, project.id, request.body.items.flatMap((item) => item.imageFileIds ?? []), filesRepository(fastify.db), fileAccessRepository(fastify.db), FINANCE_IMAGE_TYPES);
      return service.edit(project.id, request.params.purchaseOrderId, request.body);
    },
  );

  fastify.post<{ Params: { id: string; purchaseOrderId: string }; Body: IssuePurchaseOrderInput }>(
    "/projects/:id/purchase-orders/:purchaseOrderId/issue",
    { schema: { params: purchaseOrderParams, body: issueBody, response: { 200: purchaseOrderResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "approve",
      );
      return service.issue(project.id, request.params.purchaseOrderId, request.body ?? {}, user.id);
    },
  );

  fastify.post<{ Params: { id: string; purchaseOrderId: string }; Body: ReceivePurchaseOrderInput }>(
    "/projects/:id/purchase-orders/:purchaseOrderId/receive",
    { schema: { params: purchaseOrderParams, body: receiveBody, response: { 200: purchaseOrderResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "approve",
      );
      await requireFileAttachments(request, project.id, request.body.attachmentFileIds ?? [], filesRepository(fastify.db), fileAccessRepository(fastify.db));
      return service.receive(project.id, request.params.purchaseOrderId, request.body, user.id);
    },
  );

  fastify.post<{ Params: { id: string; purchaseOrderId: string }; Body: CancelPurchaseOrderInput }>(
    "/projects/:id/purchase-orders/:purchaseOrderId/cancel",
    { schema: { params: purchaseOrderParams, body: cancelBody, response: { 200: purchaseOrderResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      return service.cancel(project.id, request.params.purchaseOrderId, request.body);
    },
  );

  fastify.post<{ Params: { id: string; purchaseOrderId: string } }>(
    "/projects/:id/purchase-orders/:purchaseOrderId/close",
    { schema: { params: purchaseOrderParams, response: { 200: purchaseOrderResponse } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "approve",
      );
      return service.close(project.id, request.params.purchaseOrderId);
    },
  );

  fastify.delete<{ Params: { id: string; purchaseOrderId: string } }>(
    "/projects/:id/purchase-orders/:purchaseOrderId",
    { schema: { params: purchaseOrderParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      await service.remove(project.id, request.params.purchaseOrderId);
      return reply.status(204).send();
    },
  );
};

export default purchaseOrderRoutes;
