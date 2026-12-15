import api from "./client";

/** What each stage's share of the job is measured by. */
export type ProgressBasis = "value" | "duration" | "count";

export interface ProjectProgress {
  /** Weighted progress across the stages, 0 to 100. */
  percent: number;
  basis: ProgressBasis;
  stageCount: number;
  /** Where the stage dates say the job should be today; null when a stage has no dates. */
  plannedPercent: number | null;
  /** Negative means behind plan. */
  varianceFromPlan: number | null;
  lastMonth: { percent: number; recordedOn: string } | null;
  changeSinceLastMonth: number | null;
}

export const progressApi = {
  get: (projectId: string, buildingId?: string) =>
    api.get<ProjectProgress>(`/projects/${projectId}/progress`, { params: buildingId ? { buildingId } : undefined }).then((r) => r.data),
};
