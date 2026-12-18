import type { FastifyPluginAsync } from "fastify";
import { estimateItemsService } from "./estimate-items-service.ts";
import { proposalsRepository } from "./repository.ts";
import { proposalsService } from "./service.ts";
import { tenderService } from "./tender-service.ts";
import { DOCUMENT_KINDS, PLAN_DISCIPLINES } from "./types.ts";
import { NotFoundError } from "../../lib/errors.ts";
import { idParams } from "../../lib/schemas.ts";
import { composeTakeoffs } from "../takeoffs/compose.ts";
import type { CreateProposalPlanInput, UpdateProposalPlanInput } from "./types.ts";

const proposalPlanParams = {
  type: "object",
  required: ["id", "planId"],
  additionalProperties: false,
  properties: {
    id: { type: "string", minLength: 1 },
    planId: { type: "string", minLength: 1 },
  },
} as const;

const CALENDAR_DAY = "^\\d{4}-\\d{2}-\\d{2}$";

const createPlanBody = {
  type: "object",
  required: ["fileId"],
  additionalProperties: false,
  properties: {
    fileId: { type: "string", minLength: 1, maxLength: 100 },
    label: { type: "string", maxLength: 200 },
    sheetCode: { type: "string", maxLength: 40 },
    discipline: { type: "string", enum: PLAN_DISCIPLINES },
    revision: { type: "string", maxLength: 20 },
    kind: { type: "string", enum: DOCUMENT_KINDS },
    issueName: { type: "string", maxLength: 120 },
    issueDate: { type: "string", pattern: CALENDAR_DAY },
    designStage: { type: "string", maxLength: 80 },
    receivedOn: { type: "string", pattern: CALENDAR_DAY },
    origin: { type: "string", maxLength: 200 },
    // The decision that comes with a revised sheet: the plan it replaces, or null to keep both.
    replaces: { type: ["string", "null"], minLength: 1, maxLength: 100 },
    allowDuplicate: { type: "boolean" },
  },
} as const;

const updatePlanBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    label: { type: ["string", "null"], maxLength: 200 },
    sheetCode: { type: ["string", "null"], maxLength: 40 },
    discipline: { type: ["string", "null"], enum: [...PLAN_DISCIPLINES, null] },
    revision: { type: ["string", "null"], maxLength: 20 },
    kind: { type: "string", enum: DOCUMENT_KINDS },
    issueName: { type: ["string", "null"], maxLength: 120 },
    issueDate: { type: ["string", "null"], pattern: CALENDAR_DAY },
    designStage: { type: ["string", "null"], maxLength: 80 },
    receivedOn: { type: ["string", "null"], pattern: CALENDAR_DAY },
    origin: { type: ["string", "null"], maxLength: 200 },
  },
} as const;


const planRoutes: FastifyPluginAsync = async (fastify) => {
  const repo = proposalsRepository(fastify.db);
  const service = proposalsService(repo, estimateItemsService(fastify.db));
  const tender = tenderService(fastify.db);

  // --- Plans ---

  fastify.get<{ Params: { id: string } }>(
    "/proposals/:id/plans",
    { schema: { params: idParams } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "view");
      const exists = await repo.getById(request.params.id, orgId);
      if (!exists) throw new NotFoundError("Proposal");
      return repo.listPlans(request.params.id);
    },
  );

  fastify.post<{ Params: { id: string }; Body: CreateProposalPlanInput }>(
    "/proposals/:id/plans",
    { schema: { params: idParams, body: createPlanBody } },
    async (request, reply) => {
      const orgId = request.requireOrgPermission("proposals", "update");
      const user = request.requireAuth();
      const file = await fastify.db("uploaded_files")
        .where({ id: request.body.fileId, owner_id: user.id })
        .first<{ content_sha256: string | null } | undefined>("content_sha256");
      if (!file) throw new NotFoundError("File");
      // Registering a document never starts an analysis and never replaces
      // another document unless the request says which one.
      const plans = await tender.registerDocument(request.params.id, orgId, user.id, request.body, file.content_sha256 ?? null);
      // the proposal's drawings also appear as a take-off folder in Measure
      const proposal = await repo.getById(request.params.id, orgId);
      if (proposal) await composeTakeoffs(fastify.db).ensureForProposal(orgId, proposal.id, proposal.title, user.id);
      return reply.status(201).send(plans);
    },
  );

  fastify.patch<{ Params: { id: string; planId: string }; Body: UpdateProposalPlanInput }>(
    "/proposals/:id/plans/:planId",
    { schema: { params: proposalPlanParams, body: updatePlanBody } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "update");
      return service.updatePlan(request.params.id, orgId, request.params.planId, request.body);
    },
  );

  fastify.delete<{ Params: { id: string; planId: string } }>(
    "/proposals/:id/plans/:planId",
    {
      schema: {
        params: {
          type: "object",
          required: ["id", "planId"],
          additionalProperties: false,
          properties: {
            id: { type: "string", minLength: 1 },
            planId: { type: "string", minLength: 1 },
          },
        } as const,
      },
    },
    async (request, reply) => {
      const orgId = request.requireOrgPermission("proposals", "update");
      const exists = await repo.getById(request.params.id, orgId);
      if (!exists) throw new NotFoundError("Proposal");
      const removed = await repo.deletePlan(request.params.planId, request.params.id);
      if (removed === 0) throw new NotFoundError("Plan");
      return reply.status(204).send();
    },
  );

};

export default planRoutes;
