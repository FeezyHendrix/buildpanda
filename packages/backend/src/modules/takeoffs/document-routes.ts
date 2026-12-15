import type { FastifyPluginAsync } from "fastify";
import { preconRepository } from "../panda-ai/pdf-takeoff/repository.ts";
import { preconService } from "../panda-ai/pdf-takeoff/service.ts";
import { composeTakeoffs } from "./compose.ts";
import { takeoffDocumentsRepository } from "./document-repository.ts";
import { takeoffDocumentsService } from "./document-service.ts";
import { DOCUMENT_COLUMNS, DOCUMENT_KINDS } from "./document-types.ts";
import type { CreateDocumentBody, UpdateDocumentBody } from "./document-types.ts";
import type { DocumentLlm } from "./document-planner.ts";

const takeoffParams = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 } },
} as const;

const documentParams = {
  type: "object",
  required: ["id", "documentId"],
  additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 }, documentId: { type: "string", minLength: 1 } },
} as const;

const nullableNumber = { type: ["number", "null"] } as const;
const nullableString = { type: ["string", "null"] } as const;

const statusSchema = {
  type: "object",
  properties: { upToDate: { type: "boolean" }, changed: { type: "integer" }, removed: { type: "integer" }, added: { type: "integer" } },
} as const;

const summaryProperties = {
  id: { type: "string" },
  takeoffId: { type: "string" },
  title: { type: "string" },
  kind: { type: "string", enum: DOCUMENT_KINDS },
  request: { type: "string" },
  lineCount: { type: "integer" },
  total: nullableNumber,
  status: statusSchema,
  createdBy: nullableString,
  createdAt: { type: "string" },
  refreshedAt: { type: "string" },
} as const;

const lineSchema = {
  type: "object",
  properties: {
    rowId: { type: "string" },
    version: { type: "integer" },
    description: { type: "string" },
    qty: nullableNumber,
    unit: nullableString,
    rate: nullableNumber,
    amount: nullableNumber,
    drawing: { type: "string" },
  },
} as const;

const documentSchema = {
  type: "object",
  properties: {
    ...summaryProperties,
    leftOut: { type: "array", items: { type: "string" } },
    intro: nullableString,
    notes: nullableString,
    columns: { type: "array", items: { type: "string", enum: DOCUMENT_COLUMNS } },
    sections: {
      type: "array",
      items: { type: "object", properties: { heading: { type: "string" }, subtotal: nullableNumber, lines: { type: "array", items: lineSchema } } },
    },
  },
} as const;

const createBody = {
  type: "object",
  required: ["request"],
  additionalProperties: false,
  properties: { request: { type: "string", minLength: 3, maxLength: 600, pattern: "\\S" } },
} as const;

const updateBody = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 160, pattern: "\\S" },
    intro: { type: ["string", "null"], maxLength: 2000 },
    notes: { type: ["string", "null"], maxLength: 4000 },
  },
} as const;

interface Options {
  /** Test seam: the planner, without a live model. */
  llm?: DocumentLlm;
  llmConfigured?: () => boolean;
}

// Documents made from a take-off's measurements. Reading needs the take-off
// view permission; making, editing, updating and deleting need take-off edit.
const takeoffDocumentRoutes: FastifyPluginAsync<Options> = async (fastify, options) => {
  const takeoffs = composeTakeoffs(fastify.db);
  const service = takeoffDocumentsService({
    repo: takeoffDocumentsRepository(fastify.db),
    takeoff: async (takeoffId, orgId) => {
      const takeoff = await takeoffs.get(takeoffId, orgId);
      return { id: takeoff.id, proposalId: takeoff.proposalId };
    },
    sessions: preconService(preconRepository(fastify.db)),
    llm: options.llm,
    llmConfigured: options.llmConfigured,
  });

  fastify.get<{ Params: { id: string } }>(
    "/takeoffs/:id/documents",
    { schema: { params: takeoffParams, response: { 200: { type: "array", items: { type: "object", properties: summaryProperties } } } } },
    async (request) => {
      request.requireAuth();
      return service.list(request.params.id, request.requireOrgPermission("takeoffs", "view"));
    },
  );

  fastify.post<{ Params: { id: string }; Body: CreateDocumentBody }>(
    "/takeoffs/:id/documents",
    { schema: { params: takeoffParams, body: createBody, response: { 201: documentSchema } } },
    async (request, reply) => {
      const user = request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "edit");
      return reply.status(201).send(await service.create(request.params.id, orgId, user.id, request.body));
    },
  );

  fastify.get<{ Params: { id: string; documentId: string } }>(
    "/takeoffs/:id/documents/:documentId",
    { schema: { params: documentParams, response: { 200: documentSchema } } },
    async (request) => {
      request.requireAuth();
      return service.get(request.params.id, request.requireOrgPermission("takeoffs", "view"), request.params.documentId);
    },
  );

  fastify.patch<{ Params: { id: string; documentId: string }; Body: UpdateDocumentBody }>(
    "/takeoffs/:id/documents/:documentId",
    { schema: { params: documentParams, body: updateBody, response: { 200: documentSchema } } },
    async (request) => {
      const user = request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "edit");
      return service.update(request.params.id, orgId, user.id, request.params.documentId, request.body);
    },
  );

  fastify.post<{ Params: { id: string; documentId: string } }>(
    "/takeoffs/:id/documents/:documentId/refresh",
    { schema: { params: documentParams, response: { 200: documentSchema } } },
    async (request) => {
      const user = request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "edit");
      return service.refresh(request.params.id, orgId, user.id, request.params.documentId);
    },
  );

  fastify.delete<{ Params: { id: string; documentId: string } }>(
    "/takeoffs/:id/documents/:documentId",
    { schema: { params: documentParams } },
    async (request, reply) => {
      request.requireAuth();
      const orgId = request.requireOrgPermission("takeoffs", "edit");
      await service.remove(request.params.id, orgId, request.params.documentId);
      return reply.status(204).send();
    },
  );
};

export default takeoffDocumentRoutes;
