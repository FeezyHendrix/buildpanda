import type { FastifyPluginAsync } from "fastify";
import { NotFoundError } from "../../lib/errors.ts";
import { idParams } from "../../lib/schemas.ts";
import { filesRepository } from "../files/repository.ts";
import { proposalsRepository } from "../proposals/repository.ts";
import { composeTakeoffs } from "./compose.ts";
import { PLAN_DISCIPLINES } from "../proposals/types.ts";
import { LENGTH_UNITS, TAKEOFF_AUDIENCES } from "./types.ts";
import type { UpdateDrawingBody } from "./types.ts";
import type { AddDrawingBody, CreateTakeoffBody, LinkProposalBody, UpdateTakeoffBody } from "./types.ts";

const takeoffProperties = {
  id: { type: "string" },
  title: { type: "string" },
  audience: { type: "string", enum: TAKEOFF_AUDIENCES },
  lengthUnit: { type: "string", enum: LENGTH_UNITS },
  proposalId: { type: ["string", "null"] },
  createdBy: { type: ["string", "null"] },
  createdAt: { type: "string" },
  updatedAt: { type: "string" },
} as const;
const takeoffResponse = { type: "object", properties: takeoffProperties } as const;
const summaryResponse = {
  type: "array",
  items: {
    type: "object",
    properties: {
      ...takeoffProperties,
      proposalTitle: { type: ["string", "null"] },
      drawingCount: { type: "integer" },
      sessionCount: { type: "integer" },
    },
  },
} as const;
// drawings and sessions keep the shapes their own modules already serve
const passthroughList = { type: "array", items: { type: "object", additionalProperties: true } } as const;
const folderResponse = {
  type: "object",
  properties: { takeoff: takeoffResponse, drawings: passthroughList, sessions: passthroughList },
} as const;

const createBody = {
  type: "object",
  required: ["title"],
  additionalProperties: false,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 200, pattern: "\\S" },
    audience: { type: "string", enum: TAKEOFF_AUDIENCES },
  },
} as const;

const updateBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 200, pattern: "\\S" },
    audience: { type: "string", enum: TAKEOFF_AUDIENCES },
    lengthUnit: { type: "string", enum: LENGTH_UNITS },
  },
} as const;

const drawingBody = {
  type: "object",
  required: ["fileId"],
  additionalProperties: false,
  properties: {
    fileId: { type: "string", minLength: 1, maxLength: 100 },
    label: { type: "string", maxLength: 200 },
    sheetCode: { type: "string", maxLength: 40 },
    revision: { type: "string", maxLength: 20 },
    discipline: { type: "string", enum: PLAN_DISCIPLINES },
  },
} as const;

const drawingParams = {
  type: "object",
  required: ["id", "planId"],
  additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 }, planId: { type: "string", minLength: 1 } },
} as const;

const updateDrawingBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    label: { type: ["string", "null"], maxLength: 200 },
    sheetCode: { type: ["string", "null"], maxLength: 40 },
    discipline: { type: ["string", "null"], enum: [...PLAN_DISCIPLINES, null] },
    revision: { type: ["string", "null"], maxLength: 20 },
  },
} as const;

const linkBody = {
  type: "object",
  required: ["proposalId"],
  additionalProperties: false,
  properties: { proposalId: { type: "string", minLength: 1, maxLength: 100 } },
} as const;

// A take-off folder: drawings in, measurements on them, no proposal needed.
// Sessions on a drawing are opened by POST /precon/sessions/from-plan.
const takeoffRoutes: FastifyPluginAsync = async (fastify) => {
  const service = composeTakeoffs(fastify.db);

  fastify.get("/takeoffs", { schema: { response: { 200: summaryResponse } } }, async (request) => {
    request.requireAuth();
    return service.list(request.requireOrgPermission("takeoffs", "view"));
  });

  fastify.post<{ Body: CreateTakeoffBody }>(
    "/takeoffs",
    { schema: { body: createBody, response: { 201: takeoffResponse } } },
    async (request, reply) => {
      const user = request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "measure");
      return reply.status(201).send(await service.create(orgId, user.id, request.body));
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/takeoffs/:id",
    { schema: { params: idParams, response: { 200: folderResponse } } },
    async (request) => {
      request.requireAuth();
      return service.folder(request.params.id, request.requireOrgPermission("takeoffs", "view"));
    },
  );

  fastify.patch<{ Params: { id: string }; Body: UpdateTakeoffBody }>(
    "/takeoffs/:id",
    { schema: { params: idParams, body: updateBody, response: { 200: takeoffResponse } } },
    async (request) => {
      request.requireAuth();
      return service.update(request.params.id, request.requireOrgPermission("takeoffs", "measure"), request.body);
    },
  );

  fastify.post<{ Params: { id: string }; Body: AddDrawingBody }>(
    "/takeoffs/:id/drawings",
    { schema: { params: idParams, body: drawingBody, response: { 201: passthroughList } } },
    async (request, reply) => {
      const user = request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "measure");
      // only a file this person uploaded can become a drawing
      const file = await filesRepository(fastify.db).findById(request.body.fileId);
      if (!file || file.owner_id !== user.id) throw new NotFoundError("File");
      return reply.status(201).send(await service.addDrawing(request.params.id, orgId, user.id, request.body));
    },
  );

  fastify.patch<{ Params: { id: string; planId: string }; Body: UpdateDrawingBody }>(
    "/takeoffs/:id/drawings/:planId",
    { schema: { params: drawingParams, body: updateDrawingBody, response: { 200: passthroughList } } },
    async (request) => {
      request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "measure");
      return service.updateDrawing(request.params.id, orgId, request.params.planId, request.body);
    },
  );

  fastify.delete<{ Params: { id: string; planId: string } }>(
    "/takeoffs/:id/drawings/:planId",
    { schema: { params: drawingParams } },
    async (request, reply) => {
      request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "measure");
      await service.removeDrawing(request.params.id, orgId, request.params.planId);
      return reply.status(204).send();
    },
  );

  // Deleting a take-off removes its drawings, measurements and documents for
  // everyone, so it needs the senior take-off action, as linking does.
  fastify.delete<{ Params: { id: string } }>("/takeoffs/:id", { schema: { params: idParams } }, async (request, reply) => {
    const user = request.requireAuth();
    const orgId = request.requireOrgPermission("takeoffs", "apply");
    await fastify.db.transaction((trx) => composeTakeoffs(trx).remove(request.params.id, orgId));
    request.log.info({ takeoffId: request.params.id, userId: user.id }, "take-off deleted");
    return reply.status(204).send();
  });

  // Putting a take-off on a proposal is a sales action as well as a take-off
  // one, so it needs both permissions.
  fastify.post<{ Params: { id: string }; Body: LinkProposalBody }>(
    "/takeoffs/:id/proposal",
    { schema: { params: idParams, body: linkBody, response: { 200: takeoffResponse } } },
    async (request) => {
      request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "apply");
      request.requireOrgPermission("proposals", "update");
      const proposal = await proposalsRepository(fastify.db).getById(request.body.proposalId, orgId);
      if (!proposal) throw new NotFoundError("Proposal");
      // drawings, sessions and the folder move together or not at all
      return fastify.db.transaction((trx) => composeTakeoffs(trx).linkProposal(request.params.id, orgId, proposal.id));
    },
  );

  fastify.delete<{ Params: { id: string } }>(
    "/takeoffs/:id/proposal",
    { schema: { params: idParams, response: { 200: takeoffResponse } } },
    async (request) => {
      request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "apply");
      request.requireOrgPermission("proposals", "update");
      return fastify.db.transaction((trx) => composeTakeoffs(trx).unlinkProposal(request.params.id, orgId));
    },
  );
};

export default takeoffRoutes;
