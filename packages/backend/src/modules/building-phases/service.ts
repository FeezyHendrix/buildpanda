import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import type { BuildingPhasesRepository } from "./repository.ts";
import type { BuildingPhase, BuildingPhaseDeps, BuildingPhaseInput, BuildingPhaseRow } from "./types.ts";
function dto(row: BuildingPhaseRow): BuildingPhase {
  const count = Number(row.stage_count ?? 0), done = Number(row.done ?? 0);
  return { id: row.id, projectId: row.project_id, buildingId: row.building_id, name: row.name, sortOrder: row.sort_order,
    stageCount: count, progressPercent: Math.round(Number(row.progress ?? 0)), status: count > 0 && count === done ? "Completed" : Number(row.active ?? 0) > 0 || done > 0 ? "In Progress" : "Not started" };
}
function name(value: string) { const result = value.trim(); if (!result || result.length > 80) throw new BadRequestError("A phase name must contain 1 to 80 characters."); return result; }
async function unique(write: () => Promise<unknown>) { try { await write(); } catch (error) { if ((error as { code?: string }).code === "23505") throw new BadRequestError("A phase with that name already exists in this building."); throw error; } }
export function buildingPhasesService(repo: BuildingPhasesRepository, deps: BuildingPhaseDeps) {
  const owned = async (projectId: string, id: string) => { const row = await repo.find(projectId, id); if (!row) throw new NotFoundError("Building phase"); return row; };
  return {
    async list(projectId: string, buildingId?: string) { if (buildingId && !await deps.buildingBelongs(projectId, buildingId)) throw new NotFoundError("Building"); return (await repo.list(projectId, buildingId)).map(dto); },
    async create(projectId: string, input: BuildingPhaseInput, actorId: string) {
      if (input.buildingId && !await deps.buildingBelongs(projectId, input.buildingId)) throw new NotFoundError("Building");
      const id = generateId("bp"), rows = await repo.list(projectId);
      await unique(() => repo.create({ id, project_id: projectId, building_id: input.buildingId ?? null, name: name(input.name), sort_order: Math.max(-1, ...rows.map((row) => row.sort_order)) + 1, created_by_id: actorId }));
      return dto(await owned(projectId, id));
    },
    async rename(projectId: string, id: string, value: string) { await owned(projectId, id); await unique(() => repo.rename(projectId, id, name(value))); return dto(await owned(projectId, id)); },
    async remove(projectId: string, id: string) { await owned(projectId, id); if (!await repo.removeIfEmpty(projectId, id)) throw new ConflictError("Move the stages out of this phase before deleting it."); },
    async requireStagePhase(projectId: string, buildingId: string, id: string) { if (!await deps.buildingBelongs(projectId, buildingId)) throw new NotFoundError("Building"); const row = await owned(projectId, id); if (row.building_id && row.building_id !== buildingId) throw new BadRequestError("The phase belongs to another building."); return row.id; },
    async ensureGeneral(projectId: string, buildingId: string, actorId?: string) { if (!await deps.buildingBelongs(projectId, buildingId)) throw new NotFoundError("Building"); return repo.ensureGeneral({ id: generateId("bp"), project_id: projectId, building_id: buildingId, name: "General", sort_order: 0, created_by_id: actorId ?? null }); },
  };
}
