import type { PlanDiscipline, ProposalPlan } from "../proposals/types.ts";
import type { PreconSession } from "../panda-ai/pdf-takeoff/types.ts";

// Who the take-off speaks to: the words, groups and units the workspace offers.
export const TAKEOFF_AUDIENCES = ["surveyor", "trade", "interiors"] as const;
export type TakeoffAudience = (typeof TAKEOFF_AUDIENCES)[number];

// Display only: quantities are stored in metres whatever is shown.
export const LENGTH_UNITS = ["m", "mm"] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

export interface TakeoffRow {
  id: string;
  org_id: string;
  title: string;
  audience: TakeoffAudience;
  length_unit: LengthUnit;
  proposal_id: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface TakeoffListRow extends TakeoffRow {
  proposal_title: string | null;
  drawing_count: string | number;
  session_count: string | number;
}

export interface Takeoff {
  id: string;
  title: string;
  audience: TakeoffAudience;
  lengthUnit: LengthUnit;
  proposalId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TakeoffSummary extends Takeoff {
  proposalTitle: string | null;
  drawingCount: number;
  sessionCount: number;
}

export interface TakeoffFolder {
  takeoff: Takeoff;
  drawings: ProposalPlan[];
  sessions: PreconSession[];
}

export interface CreateTakeoffBody {
  title: string;
  audience?: TakeoffAudience;
}

export interface UpdateTakeoffBody {
  title?: string;
  audience?: TakeoffAudience;
  lengthUnit?: LengthUnit;
}

export interface AddDrawingBody {
  fileId: string;
  label?: string;
  sheetCode?: string;
  revision?: string;
  discipline?: PlanDiscipline;
}

export interface UpdateDrawingBody {
  label?: string | null;
  sheetCode?: string | null;
  discipline?: PlanDiscipline | null;
  revision?: string | null;
}

export interface LinkProposalBody {
  proposalId: string;
}
