import { BadRequestError } from "../../lib/errors.ts";
import { requireDateRange } from "../../lib/date-range.ts";
import { generateId } from "../../lib/ids.ts";
import type { CreateProjectInput, ProjectPhaseInput } from "./types.ts";
import type { NewPhaseRecord } from "./repository.ts";
import type { BuildingPhaseRow } from "../building-phases/types.ts";
import type { ProjectTemplate } from "./templates.ts";

export function templateProgramme(template: ProjectTemplate): ProjectPhaseInput[] {
  const groups: Record<string, string[]> = {
    "residential-new-build": ["Pre-Construction", "Pre-Construction", "Sub-structure", "Superstructure", "Services", "Finishes", "Finishes"],
    "residential-renovation": ["Pre-Construction", "Pre-Construction", "Enabling Works", "Structure & Services", "Finishes", "Finishes"],
    "residential-extension": ["Pre-Construction", "Sub-structure", "Superstructure", "Superstructure", "Finishes", "Finishes"],
    "residential-fit-out": ["Pre-Construction", "Services", "Finishes", "Finishes", "Handover"],
  };
  const phases = new Map<string, ProjectPhaseInput>();
  for (const [index, stage] of template.stages.entries()) {
    const name = groups[template.id]?.[index] ?? stage.name;
    const phase = phases.get(name) ?? { name, sortOrder: phases.size, stages: [] };
    phase.stages.push({ name: stage.name, durationWeeks: stage.durationWeeks }); phases.set(name, phase);
  }
  return [...phases.values()];
}

export function buildProgramme(input: CreateProjectInput, projectId: string, buildingId: string, actorId: string | null, template?: ProjectTemplate) {
  requireDateRange(input.startDate, input.endDate);
  const requested = input.phases ?? (template ? templateProgramme(template) : []);
  if (requested.length > 50) throw new BadRequestError("A project can contain at most 50 building phases at creation.");
  const names = new Set<string>(), buildingPhases: BuildingPhaseRow[] = [], stages: NewPhaseRecord[] = [];
  for (const [index, phase] of requested.entries()) {
    const name = phase.name.trim(), key = name.toLowerCase();
    if (!name || name.length > 80 || names.has(key)) throw new BadRequestError("Phase names must be unique and contain 1 to 80 characters.");
    if (phase.stages.length > 100) throw new BadRequestError("A phase can contain at most 100 stages.");
    names.add(key);
    const id = generateId("bp");
    buildingPhases.push({ id, project_id: projectId, building_id: buildingId, name, sort_order: phase.sortOrder ?? index, created_by_id: actorId });
    for (const stage of phase.stages) {
      if (!stage.name.trim() || stage.name.trim().length > 80) throw new BadRequestError("Stage names must contain 1 to 80 characters.");
      requireDateRange(stage.startDate, stage.targetDate);
      for (const date of [stage.startDate, stage.targetDate]) if (date && ((input.startDate && date < input.startDate) || (input.endDate && date > input.endDate))) throw new BadRequestError("Stage dates must fall within the project dates.");
      stages.push({ id: generateId("stage"), project_id: projectId, building_id: buildingId, building_phase_id: id, name: stage.name.trim(), status: "Pending",
        start_date: stage.startDate ?? null, end_date: stage.targetDate ?? null, baseline_start_date: stage.startDate ?? null, baseline_end_date: stage.targetDate ?? null,
        created_by_id: actorId, date_range: stage.durationWeeks ? `${stage.durationWeeks} weeks` : "", sort_order: stages.length });
    }
  }
  return { buildingPhases, stages };
}
