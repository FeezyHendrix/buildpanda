import { buildProgramme } from "./programme.ts";
import type { BuildingPhaseRow } from "../building-phases/types.ts";
import { generateId } from "../../lib/ids.ts";
import type { CurrencyCode } from "../../lib/currencies.ts";
import { BadRequestError } from "../../lib/errors.ts";
import type {
  NewPhaseRecord,
  NewProjectBuildingRecord,
  NewProjectRecord,
  TaskSeed,
} from "./repository.ts";
import { findTemplate, type ProjectTemplate } from "./templates.ts";
import { toProjectTypeCode } from "./project-type.ts";
import type { CreateProjectInput } from "./types.ts";

const TEMPLATE_BOARD_COLUMNS = [
  { name: "To Do", status: "Todo" },
  { name: "Doing", status: "Doing" },
  { name: "Done", status: "Done" },
] as const;

/**
 * Default board (same shape as the tasks module's lazily-created one) with
 * the template's starter tasks in the "To Do" column, in stage order.
 */
function templateTaskSeed(
  projectId: string,
  buildingId: string,
  template: ProjectTemplate,
  ownerId: string | null,
): TaskSeed {
  const boardId = generateId("board");
  const columns = TEMPLATE_BOARD_COLUMNS.map((col, idx) => ({
    id: generateId("tcol"),
    board_id: boardId,
    name: col.name,
    status: col.status,
    position: idx,
  }));
  const todoColumnId = columns[0]!.id;
  const tasks = template.stages.flatMap((stage) =>
    stage.tasks.map((title) => ({ title, stageName: stage.name })),
  );
  return {
    board: {
      id: boardId,
      project_id: projectId,
      building_id: buildingId,
      name: "Tasks",
      is_default: true,
      created_by_id: ownerId,
    },
    columns,
    tasks: tasks.map((task, idx) => ({
      id: generateId("task"),
      project_id: projectId,
      building_id: buildingId,
      board_id: boardId,
      column_id: todoColumnId,
      title: task.title,
      description: `Stage: ${task.stageName}`,
      description_html: null,
      assignee_id: null,
      assignee_team_member_id: null,
      due_date: null,
      priority: "Medium",
      labels: JSON.stringify([]),
      position: idx,
      source_type: "template",
      source_id: template.id,
      created_by_id: ownerId,
    })),
  };
}

export function buildCreate(
  input: CreateProjectInput,
  ownerId: string | null,
  organizationId: string | null,
  actorId: string | null = ownerId,
): {
  project: NewProjectRecord;
  buildings: NewProjectBuildingRecord[];
  phases: NewPhaseRecord[];
  buildingPhases: BuildingPhaseRow[];
  financesCurrency: CurrencyCode;
  taskSeed?: TaskSeed;
} {
  const projectId = generateId("prj");
  const realBuildingId = generateId("bld");
  const address = [input.location.city, input.location.state, input.location.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");

  const project: NewProjectRecord = {
    start_date: input.startDate ?? null,
    completion_date: input.endDate ?? null,
    id: projectId,
    owner_id: ownerId,
    organization_id: organizationId,
    name: input.title,
    address,
    status: "On Track",
    health_score: 0,
    risk: "Low",
    progress_percent: 0,
    budget_total: input.details.budgetMax,
    budget_used: 0,
    currency: input.details.currency,
    pending_approvals: 0,
    folder_tone: "orange",
    budget_min: input.details.budgetMin,
    budget_max: input.details.budgetMax,
    project_type: toProjectTypeCode(input.projectType),
    setup: {
      projectType: input.projectType,
      location: input.location,
      buildingType: input.details.buildingType,
      timeline: input.details.timeline,
      fundingMethod: input.details.fundingMethod,
      involvementLevel: input.management.involvementLevel,
      riskOptions: input.management.riskOptions,
    },
  };

  const buildings: NewProjectBuildingRecord[] = [
    {
      id: realBuildingId,
      project_id: projectId,
      name: input.title,
      kind: "real",
      status: "active",
      sort_order: 0,
      progress_percent: 0,
    },
    {
      id: `bld_shared_${projectId}`,
      project_id: projectId,
      name: "Shared",
      kind: "shared",
      status: "active",
      sort_order: -1,
      progress_percent: 0,
    },
  ];

  const template = input.templateId ? findTemplate(input.templateId) : undefined;
  if (input.templateId && !template) {
    throw new BadRequestError("Unknown project template.");
  }
  if (template && toProjectTypeCode(template.projectType) !== toProjectTypeCode(input.projectType)) {
    throw new BadRequestError("Choose a template that matches your project type, or start blank.");
  }

  // Blank means blank. "Start from scratch" used to seed seven house stages —
  // a road job then opened onto Foundation, Superstructure and Finishes, and
  // the PM's first act was 21 clicks of deletion.
  const { buildingPhases, stages: phases } = buildProgramme(input, projectId, realBuildingId, actorId, template);
  const taskTemplate = template && input.phases ? { ...template, stages: template.stages.filter((stage) => input.phases!.some((phase) => phase.stages.some((entry) => entry.name.trim() === stage.name))) } : template;
  const taskSeed = taskTemplate?.stages.length ? templateTaskSeed(projectId, realBuildingId, taskTemplate, actorId) : undefined;

  return { project, buildings, phases, buildingPhases, financesCurrency: input.details.currency, taskSeed };
}
