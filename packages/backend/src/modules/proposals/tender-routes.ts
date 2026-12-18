import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { idParams } from "../../lib/schemas.ts";
import { attentionService } from "./attention-service.ts";
import { tenderService } from "./tender-service.ts";
import { BID_DECISIONS, type BidDecisionInput } from "./types.ts";

const bidDecisionBody = {
  type: "object",
  required: ["decision"],
  additionalProperties: false,
  properties: {
    decision: { type: "string", enum: BID_DECISIONS },
    reason: { type: "string", maxLength: 1000 },
    reviewOn: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  },
} as const;

// "null" as well: confirming needs no note, so a POST with no body at all is a valid confirmation.
const confirmBasisBody = {
  type: ["object", "null"],
  additionalProperties: false,
  properties: { note: { type: "string", maxLength: 2000 } },
} as const;

// The response schemas are allowlists: a field a service adds later does not
// reach a browser until it is named here.
const basisResponse = {
  type: "object",
  properties: {
    state: { type: "string", enum: ["none", "confirmed", "changed"] },
    currentCount: { type: "integer" },
    confirmation: {
      type: ["object", "null"],
      properties: {
        id: { type: "string" },
        confirmedAt: { type: "string" },
        confirmedBy: { type: ["string", "null"] },
        confirmedByName: { type: ["string", "null"] },
        note: { type: ["string", "null"] },
        documentCount: { type: "integer" },
      },
    },
    changes: { type: "object", properties: { added: { type: "integer" }, removed: { type: "integer" } } },
  },
} as const;

const attentionResponse = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          severity: { type: "string", enum: ["blocker", "warning", "info"] },
          count: { type: ["integer", "null"] },
          blocks: { type: ["string", "null"] },
          // facts differ by key; each is a small flat record written in attention.ts
          data: { type: "object", additionalProperties: true },
        },
      },
    },
  },
} as const;

/** Whether the caller holds a permission, for a read that shows less without it instead of refusing. */
function holds(request: FastifyRequest, resource: string, action: string): boolean {
  try {
    request.requireOrgPermission(resource, action);
    return true;
  } catch {
    return false;
  }
}

// The tender side of a proposal: the bid decision, the confirmed document
// basis and the queue of what needs a person.
const tenderRoutes: FastifyPluginAsync = async (fastify) => {
  const tender = tenderService(fastify.db);
  const attention = attentionService(fastify.db);

  // Deciding to pursue is deciding to price, so it takes the right that opens a priced version.
  fastify.post<{ Params: { id: string }; Body: BidDecisionInput }>(
    "/proposals/:id/bid-decision",
    { schema: { params: idParams, body: bidDecisionBody } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "create");
      const user = request.requireAuth();
      return tender.decideBid(request.params.id, orgId, user.id, request.body);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/proposals/:id/basis",
    { schema: { params: idParams, response: { 200: basisResponse } } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "view");
      return tender.getBasis(request.params.id, orgId);
    },
  );

  fastify.post<{ Params: { id: string }; Body: { note?: string } | null }>(
    "/proposals/:id/basis/confirm",
    { schema: { params: idParams, body: confirmBasisBody, response: { 200: basisResponse } } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "update");
      const user = request.requireAuth();
      return tender.confirmBasis(request.params.id, orgId, user.id, request.body?.note);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/proposals/:id/attention",
    { schema: { params: idParams, response: { 200: attentionResponse } } },
    async (request) => {
      const orgId = request.requireOrgPermission("proposals", "view");
      // take-offs have their own permission: without it the queue says nothing about them
      return { items: await attention.forProposal(request.params.id, orgId, { takeoffs: holds(request, "takeoffs", "view") }) };
    },
  );
};

export default tenderRoutes;
