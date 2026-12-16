import { generateId } from "../../lib/ids.ts";
import { statusFromVariance } from "../projects/standing.ts";
import type { ProjectStatus } from "../projects/types.ts";
import type { ProgressRepository } from "./repository.ts";
import type { ProgressBasis, ProgressFigures, ProgressStage, ProjectProgress } from "./types.ts";

const DAY_MS = 86_400_000;
const day = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Inclusive length of a stage in days, or null when it has no usable dates. */
function durationDays(stage: ProgressStage): number | null {
  if (!stage.startDate || !stage.endDate) return null;
  const days = (day(stage.endDate) - day(stage.startDate)) / DAY_MS + 1;
  return days > 0 ? days : null;
}

/**
 * A stage's share of the job. Contract value is the measure a valuation uses,
 * so it wins when every stage has one. Planned duration is next. With neither,
 * every stage counts the same and the basis says so.
 */
function weigh(stages: ProgressStage[]): { basis: ProgressBasis; weights: number[] } {
  if (stages.every((s) => s.value > 0)) return { basis: "value", weights: stages.map((s) => s.value) };
  const durations = stages.map(durationDays);
  if (durations.every((d): d is number => d !== null)) return { basis: "duration", weights: durations };
  return { basis: "count", weights: stages.map(() => 1) };
}

/** How far through its dates a stage should be on `today`, 0 to 1. */
function plannedFraction(stage: ProgressStage, today: string): number | null {
  const days = durationDays(stage);
  if (days === null) return null;
  const elapsed = (day(today) - day(stage.startDate!)) / DAY_MS + 1;
  return Math.max(0, Math.min(1, elapsed / days));
}

export function progressFigures(stages: ProgressStage[], today: string): ProgressFigures {
  if (stages.length === 0) return { percent: 0, basis: "count", stageCount: 0, plannedPercent: null };
  const { basis, weights } = weigh(stages);
  const total = weights.reduce((sum, w) => sum + w, 0);
  // a stage marked Done is complete whatever its percentage field says
  const done = stages.map((s) => (s.status === "Done" ? 100 : Math.max(0, Math.min(100, s.progressPercent))));
  const percent = Math.round(done.reduce((sum, p, i) => sum + p * weights[i]!, 0) / total);
  const planned = stages.map((s) => plannedFraction(s, today));
  const plannedPercent = planned.every((p): p is number => p !== null)
    ? Math.round((planned.reduce((sum, p, i) => sum + p * weights[i]!, 0) / total) * 100)
    : null;
  return { percent, basis, stageCount: stages.length, plannedPercent };
}

/** The last day of the month before `today`, as YYYY-MM-DD. */
export function endOfPreviousMonth(today: string): string {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  return new Date(d.getTime() - DAY_MS).toISOString().slice(0, 10);
}

export interface ProgressDeps {
  /** The project's stages, read through the stages module. */
  stages: (projectId: string, buildingId?: string) => Promise<ProgressStage[]>;
  /** Stores the project's progress and the status the programme implies, so every screen reads one figure. */
  setStanding?: (projectId: string, standing: { status: ProjectStatus; progress_percent: number }) => Promise<void>;
  today?: () => string;
}

export function progressService(repository: ProgressRepository, deps: ProgressDeps) {
  const today = deps.today ?? (() => new Date().toISOString().slice(0, 10));

  const variance = (figures: ProgressFigures) => (figures.plannedPercent === null ? null : figures.percent - figures.plannedPercent);

  async function record(projectId: string): Promise<void> {
    const figures = progressFigures(await deps.stages(projectId), today());
    await deps.setStanding?.(projectId, { status: statusFromVariance(variance(figures)), progress_percent: figures.percent });
    await repository.upsertSnapshot({
      id: generateId("pps"),
      project_id: projectId,
      recorded_on: today(),
      percent: figures.percent,
      basis: figures.basis,
      stage_count: figures.stageCount,
    });
  }

  return {
    /** Each building's progress on the same weighting as the project figure. */
    async byBuilding(projectId: string): Promise<Map<string, number>> {
      const groups = new Map<string, ProgressStage[]>();
      for (const stage of await deps.stages(projectId)) {
        if (!stage.buildingId) continue;
        groups.set(stage.buildingId, [...(groups.get(stage.buildingId) ?? []), stage]);
      }
      return new Map([...groups].map(([buildingId, stages]) => [buildingId, progressFigures(stages, today()).percent]));
    },

    /** Takes today's reading. Called after anything that changes a stage's progress, value or dates. */
    record,

    async get(projectId: string, buildingId?: string): Promise<ProjectProgress> {
      const figures = progressFigures(await deps.stages(projectId, buildingId), today());
      const varianceFromPlan = variance(figures);
      // shortcut: readings are kept for the whole project only, so one building of a
      // multi-building project has no month comparison. Add a building column when that is wanted.
      if (buildingId) return { ...figures, varianceFromPlan, lastMonth: null, changeSinceLastMonth: null };
      // Time alone moves the plan, so a project can fall behind with no edit. Reading progress keeps its status honest.
      await deps.setStanding?.(projectId, { status: statusFromVariance(varianceFromPlan), progress_percent: figures.percent });
      // A project that predates this table gets its first reading on first view, so next month has something to compare with.
      if (!(await repository.hasAny(projectId))) await record(projectId);
      const previous = await repository.latestOnOrBefore(projectId, endOfPreviousMonth(today()));
      return {
        ...figures,
        varianceFromPlan,
        lastMonth: previous ? { percent: previous.percent, recordedOn: previous.recorded_on } : null,
        changeSinceLastMonth: previous ? figures.percent - previous.percent : null,
      };
    },
  };
}

export type ProgressService = ReturnType<typeof progressService>;
