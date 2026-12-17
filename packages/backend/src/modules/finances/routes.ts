import { expenseReaderId } from "../transactions/access.ts";
import { depositBody, cashFlowBody } from "./input-schemas.ts";
import { requireFileAttachments } from "../files/access.ts";
import { fileAccessRepository } from "../files/access-repository.ts";
import { filesRepository } from "../files/repository.ts";
import type { FastifyPluginAsync } from "fastify";
import { assertProjectPermission, canRequestProjectPermission } from "../../lib/authorization.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { purchaseOrdersRepository } from "../purchase-orders/repository.ts";
import { transactionsRepository } from "../transactions/repository.ts";
import { financesRepository } from "./repository.ts";
import { stageCostsService } from "./stage-costs.ts";
import {
  financesService,
  type CashFlowInput,
  type CreateMilestoneInput,
  type DepositInput,
  type RaiseDisputeInput,
  type RecordVariationInput,
  type UpdateContractSumInput,
  type UpdateContractTermsInput,
  type UpdateMilestoneInput,
} from "./service.ts";
import financeSummaryRoutes from "./summary-routes.ts";
import {
  ADVANCE_RECOVERY_MODES,
  CONTRACT_FORMS,
  CONTRACT_TYPES,
  RETENTION_RELEASE_MODES,
  VALUATION_FREQUENCIES,
} from "./types.ts";

const DATE_PATTERN = "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$";

const projectIdParams = {
  type: "object",
  properties: { id: { type: "string", minLength: 1 } },
  required: ["id"],
  additionalProperties: false,
} as const;

const milestoneParams = {
  type: "object",
  required: ["id", "milestoneId"],
  additionalProperties: false,
  properties: {
    id: { type: "string", minLength: 1 },
    milestoneId: { type: "string", minLength: 1 },
  },
} as const;


const disputeBody = {
  type: "object",
  required: ["reason"],
  additionalProperties: false,
  properties: {
    reason: { type: "string", minLength: 1, maxLength: 2000 },
  },
} as const;

const milestoneBody = {
  type: "object",
  required: ["name", "phase", "amount"],
  additionalProperties: false,
  properties: {
    name: { type: "string", minLength: 1, maxLength: 200 },
    phase: { type: "string", minLength: 1, maxLength: 200 },
    amount: { type: "number", minimum: 0 },
    percentComplete: { type: "integer", minimum: 0, maximum: 100 },
    status: { type: "string", enum: ["Completed", "InProgress", "Pending"] },
    inspectorSignOff: { type: "string", enum: ["Verified", "Scheduled", "Pending"] },
  },
} as const;

const contractSumBody = {
  type: "object",
  required: ["contractSum"],
  additionalProperties: false,
  properties: {
    contractSum: { type: "number", minimum: 0 },
  },
} as const;

const variationBody = {
  type: "object",
  required: ["amount", "description"],
  additionalProperties: false,
  properties: {
    amount: { type: "number" },
    description: { type: "string", minLength: 1, maxLength: 500 },
  },
} as const;

const milestonePatchBody = {
  type: "object",
  additionalProperties: false,
  properties: milestoneBody.properties,
} as const;

const contractTermsBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    contractSum: { type: "number", minimum: 0 },
    contractType: { type: "string", enum: [...CONTRACT_TYPES] },
    retentionRate: { type: "number", minimum: 0, maximum: 1 },
    retentionReleaseMode: { type: "string", enum: [...RETENTION_RELEASE_MODES] },
    advancePercentage: { type: "number", minimum: 0, maximum: 1 },
    advanceRecoveryMode: { type: "string", enum: [...ADVANCE_RECOVERY_MODES] },
    // Every rate is a FRACTION (0.05 = 5%), including this one — it used to be
    // stored as a percentage next to fractional neighbours.
    advanceRecoveryRate: { type: "number", minimum: 0, maximum: 1 },
    advanceRecoveryFromCertificate: { type: "integer", minimum: 1 },
    retentionCapPercent: { type: "number", minimum: 0, maximum: 1 },
    vatRate: { type: "number", minimum: 0, maximum: 1 },
    liquidatedDamagesRate: { type: "number", minimum: 0 },
    liquidatedDamagesCapPercent: { type: "number", minimum: 0, maximum: 1 },
    commencementDate: { type: ["string", "null"], pattern: DATE_PATTERN },
    completionDate: { type: ["string", "null"], pattern: DATE_PATTERN },
    employerName: { type: ["string", "null"], maxLength: 200 },
    contractorName: { type: ["string", "null"], maxLength: 200 },
    contractForm: { type: ["string", "null"], enum: [...CONTRACT_FORMS, null] },
    valuationFrequency: { type: "string", enum: [...VALUATION_FREQUENCIES] },
    paymentTermsDays: { type: "integer", minimum: 0 },
    defectsLiabilityDays: { type: "integer", minimum: 0 },
    defectsPeriodMonths: { type: "integer", minimum: 0 },
    contractNotes: { type: ["string", "null"], maxLength: 2000 },
  },
} as const;

const stageCostsResponse = {
  200: {
    type: "object",
    required: ["stages"],
    properties: {
      stages: {
        type: "array",
        items: {
          type: "object",
          required: ["stageId", "committed", "actual", "currency"],
          properties: {
            stageId: { type: "string" },
            committed: { type: "number" },
            actual: { type: "number" },
            currency: { type: "string" },
          },
        },
      },
    },
  },
} as const;

const financeRoutes: FastifyPluginAsync = async (fastify) => {
  const repository = financesRepository(fastify.db);
  const service = financesService(repository, {
    notifications: notificationsService(notificationsRepository(fastify.db), fastify.queue),
  });
  const stageCosts = (readerId: string | undefined) => stageCostsService({
    finances: repository,
    transactions: transactionsRepository(fastify.db, readerId),
    purchaseOrders: purchaseOrdersRepository(fastify.db),
  });
  await fastify.register(financeSummaryRoutes);
  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/finances",
    { schema: { params: projectIdParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      return service.getByProject(project.id, canRequestProjectPermission(request, project, "finances", "viewCosts"));
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/finances/stage-costs",
    { schema: { params: projectIdParams, response: stageCostsResponse } },
    async (request) => {
      // What a stage has cost is the contractor's own position, not the
      // client's — it takes viewCosts, not plain view.
      const project = await request.requireProjectPermission(request.params.id, "finances", "viewCosts");
      return stageCosts(expenseReaderId(request, project)).byProject(project.id);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/finances/events",
    { schema: { params: projectIdParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      return service.listEvents(project.id);
    },
  );

  fastify.post<{ Params: { id: string }; Body: DepositInput }>(
    "/projects/:id/finances/deposits",
    { schema: { params: projectIdParams, body: depositBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      await requireFileAttachments(request, project.id, [request.body.proofFileId], filesRepository(fastify.db), fileAccessRepository(fastify.db), ["image/jpeg", "image/png", "application/pdf"]);
      const finances = await service.deposit(project.id, request.body, { id: user.id, name: user.name });
      return reply.status(201).send(finances);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/projects/:id/finances/cash-flow",
    { schema: { params: projectIdParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      return service.listCashFlowEntries(project.id);
    },
  );

  fastify.post<{ Params: { id: string }; Body: CashFlowInput }>(
    "/projects/:id/finances/cash-flow",
    { schema: { params: projectIdParams, body: cashFlowBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      const entry = await service.addCashFlowEntry(project.id, request.body, { id: user.id, name: user.name });
      return reply.status(201).send(entry);
    },
  );

  fastify.post<{ Params: { id: string }; Body: CreateMilestoneInput }>(
    "/projects/:id/finances/milestones",
    { schema: { params: projectIdParams, body: milestoneBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      const milestone = await service.createMilestone(project.id, request.body, { id: user.id, name: user.name });
      return reply.status(201).send(milestone);
    },
  );

  fastify.patch<{
    Params: { id: string; milestoneId: string };
    Body: UpdateMilestoneInput;
  }>(
    "/projects/:id/finances/milestones/:milestoneId",
    { schema: { params: milestoneParams, body: milestonePatchBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      return service.updateMilestone(
        project.id,
        request.params.milestoneId,
        request.body,
        { id: user.id, name: user.name },
      );
    },
  );

  fastify.delete<{ Params: { id: string; milestoneId: string } }>(
    "/projects/:id/finances/milestones/:milestoneId",
    { schema: { params: milestoneParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      await service.deleteMilestone(project.id, request.params.milestoneId, { id: user.id, name: user.name });
      return reply.status(204).send();
    },
  );

  fastify.post<{ Params: { id: string; milestoneId: string } }>(
    "/projects/:id/finances/milestones/:milestoneId/release",
    { schema: { params: milestoneParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "approve");
      const user = request.requireAuth();
      const milestone = await service.releaseMilestone(
        project.id,
        request.params.milestoneId,
        { id: user.id, name: user.name },
      );
      return reply.status(200).send(milestone);
    },
  );

  fastify.get<{ Params: { id: string; milestoneId: string } }>(
    "/projects/:id/finances/milestones/:milestoneId/disputes",
    { schema: { params: milestoneParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      return service.listDisputes(project.id, request.params.milestoneId);
    },
  );

  fastify.post<{
    Params: { id: string; milestoneId: string };
    Body: RaiseDisputeInput;
  }>(
    "/projects/:id/finances/milestones/:milestoneId/disputes",
    { schema: { params: milestoneParams, body: disputeBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "dispute");
      const user = request.requireAuth();
      const dispute = await service.raiseDispute(
        project.id,
        request.params.milestoneId,
        request.body,
        { id: user.id, name: user.name },
      );
      return reply.status(201).send(dispute);
    },
  );

  fastify.post<{ Params: { id: string }; Body: UpdateContractSumInput }>(
    "/projects/:id/finances/contract-sum",
    { schema: { params: projectIdParams, body: contractSumBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      const finances = await service.updateContractSum(
        project.id,
        request.body,
        { id: user.id, name: user.name },
      );
      return reply.status(200).send(finances);
    },
  );

  fastify.post<{ Params: { id: string }; Body: RecordVariationInput }>(
    "/projects/:id/finances/variations",
    { schema: { params: projectIdParams, body: variationBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      const finances = await service.recordVariation(
        project.id,
        request.body,
        { id: user.id, name: user.name },
      );
      return reply.status(200).send(finances);
    },
  );

  fastify.put<{ Params: { id: string }; Body: UpdateContractTermsInput }>(
    "/projects/:id/finances/contract-terms",
    { schema: { params: projectIdParams, body: contractTermsBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      const user = request.requireAuth();
      const finances = await service.updateContractTerms(
        project.id,
        request.body,
        { id: user.id, name: user.name },
      );
      return reply.status(200).send(finances);
    },
  );
};

export default financeRoutes;
