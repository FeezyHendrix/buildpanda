import api from "./client";
import type { AddPlanInput, ProposalPlan, UpdatePlanInput } from "./proposals";
import type { PreconSession } from "./precon";

/** Who the take-off speaks to: the words, groups and units the workspace offers. */
export const TAKEOFF_AUDIENCES = ["surveyor", "trade", "interiors"] as const;
export type TakeoffAudience = (typeof TAKEOFF_AUDIENCES)[number];

/** Display only: quantities are stored in metres whatever is shown. */
export type LengthUnit = "m" | "mm";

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

export interface CreateTakeoffInput {
  title: string;
  audience: TakeoffAudience;
}

export interface UpdateTakeoffInput {
  title?: string;
  audience?: TakeoffAudience;
  lengthUnit?: LengthUnit;
}

export const takeoffsApi = {
  list: () => api.get<TakeoffSummary[]>("/takeoffs").then((r) => r.data),
  create: (body: CreateTakeoffInput) => api.post<Takeoff>("/takeoffs", body).then((r) => r.data),
  folder: (id: string) => api.get<TakeoffFolder>(`/takeoffs/${id}`).then((r) => r.data),
  update: (id: string, body: UpdateTakeoffInput) => api.patch<Takeoff>(`/takeoffs/${id}`, body).then((r) => r.data),
  addDrawing: (id: string, body: AddPlanInput) => api.post<ProposalPlan[]>(`/takeoffs/${id}/drawings`, body).then((r) => r.data),
  updateDrawing: (id: string, planId: string, body: UpdatePlanInput) =>
    api.patch<ProposalPlan[]>(`/takeoffs/${id}/drawings/${planId}`, body).then((r) => r.data),
  removeDrawing: (id: string, planId: string) => api.delete(`/takeoffs/${id}/drawings/${planId}`).then(() => undefined),
  remove: (id: string) => api.delete(`/takeoffs/${id}`).then(() => undefined),
  unlinkProposal: (id: string) => api.delete<Takeoff>(`/takeoffs/${id}/proposal`).then((r) => r.data),
  linkProposal: (id: string, proposalId: string) => api.post<Takeoff>(`/takeoffs/${id}/proposal`, { proposalId }).then((r) => r.data),
};
