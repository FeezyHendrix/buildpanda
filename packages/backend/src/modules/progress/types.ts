export const PROGRESS_BASES = ["value", "duration", "count"] as const;
/** What each stage's share of the whole is measured by. */
export type ProgressBasis = (typeof PROGRESS_BASES)[number];

/** The stage fields progress is worked out from. */
export interface ProgressStage {
  /** Present on a multi-building project. */
  buildingId?: string | null;
  status: string;
  progressPercent: number;
  value: number;
  startDate: string | null;
  endDate: string | null;
}

export interface ProgressSnapshotRow {
  id: string;
  project_id: string;
  recorded_on: string;
  percent: number;
  basis: ProgressBasis;
  stage_count: number;
}

export interface ProgressFigures {
  /** Weighted progress across the stages, 0 to 100. */
  percent: number;
  basis: ProgressBasis;
  stageCount: number;
  /** Where the stage dates say the job should be today; null when a stage has no dates. */
  plannedPercent: number | null;
}

export interface ProjectProgress extends ProgressFigures {
  /** percent minus plannedPercent: negative means behind plan. */
  varianceFromPlan: number | null;
  /** The last reading taken on or before the final day of the previous month. */
  lastMonth: { percent: number; recordedOn: string } | null;
  /** percent minus lastMonth.percent. */
  changeSinceLastMonth: number | null;
}
