import type { FastifyPluginAsync } from "fastify";
import { buildingsRepository } from "../buildings/repository.ts";
import { buildingPhasesRepository } from "./repository.ts";
import { buildingPhasesService } from "./service.ts";
import type { BuildingPhaseInput } from "./types.ts";
const params = { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", minLength: 1 } } } as const;
const detailParams = { ...params, required: ["id", "phaseId"], properties: { ...params.properties, phaseId: { type: "string", minLength: 1 } } } as const;
const body = { type: "object", additionalProperties: false, required: ["name"], properties: { name: { type: "string", minLength: 1, maxLength: 80 }, buildingId: { type: ["string", "null"], minLength: 1 } } } as const;
const phase = { type: "object", properties: { id: { type: "string" }, projectId: { type: "string" }, buildingId: { type: ["string", "null"] }, name: { type: "string" }, sortOrder: { type: "integer" }, stageCount: { type: "integer" }, progressPercent: { type: "number" }, status: { type: "string" } } } as const;
const routes: FastifyPluginAsync = async (app) => {
  const service = buildingPhasesService(buildingPhasesRepository(app.db), { buildingBelongs: async (projectId, buildingId) => (await buildingsRepository(app.db).findById(buildingId))?.project_id === projectId });
  app.get<{ Params: { id: string }; Querystring: { buildingId?: string } }>("/projects/:id/building-phases", { schema: { params, querystring: { type: "object", additionalProperties: false, properties: { buildingId: { type: "string", minLength: 1 } } }, response: { 200: { type: "array", items: phase } } } }, async (request) => { await request.requireProjectPermission(request.params.id, "stages", "view"); return service.list(request.params.id, request.query.buildingId); });
  app.post<{ Params: { id: string }; Body: BuildingPhaseInput }>("/projects/:id/building-phases", { schema: { params, body, response: { 201: phase } } }, async (request, reply) => { await request.requireProjectPermission(request.params.id, "stages", "manage"); return reply.code(201).send(await service.create(request.params.id, request.body, request.requireAuth().id)); });
  app.patch<{ Params: { id: string; phaseId: string }; Body: { name: string } }>("/projects/:id/building-phases/:phaseId", { schema: { params: detailParams, body: { ...body, properties: { name: body.properties.name } }, response: { 200: phase } } }, async (request) => { await request.requireProjectPermission(request.params.id, "stages", "manage"); return service.rename(request.params.id, request.params.phaseId, request.body.name); });
  app.delete<{ Params: { id: string; phaseId: string } }>("/projects/:id/building-phases/:phaseId", { schema: { params: detailParams } }, async (request, reply) => { await request.requireProjectPermission(request.params.id, "stages", "manage"); await service.remove(request.params.id, request.params.phaseId); return reply.code(204).send(); });
};
export default routes;
