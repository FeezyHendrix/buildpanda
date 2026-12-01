import type { Knex } from "knex";
import { buildStagesReadService } from "../stages/wiring.ts";
import { progressRepository } from "./repository.ts";
import { progressService } from "./service.ts";

/** Progress reads stages through the stages module, never its tables. */
export function buildProgressService(db: Knex) {
  return progressService(progressRepository(db), {
    stages: (projectId, buildingId) => buildStagesReadService(db).list(projectId, buildingId),
  });
}
