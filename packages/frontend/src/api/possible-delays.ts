import api from "./client";
import type { RaiseDelayInput } from "./activities";

export type PossibleDelayStatus = "pending" | "confirmed" | "dismissed";

/** A delay Panda AI read in a daily log entry, waiting for a schedule manager to confirm or dismiss it. */
export interface PossibleDelay {
  id: string;
  activityId: string;
  activityName: string;
  entryId: string;
  writtenBy: string | null;
  logDate: string;
  reasonCode: string;
  reasonName: string;
  summary: string;
  evidence: string;
  daysLost: number | null;
  status: PossibleDelayStatus;
  delayId: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export type ConfirmDelayBody = Omit<RaiseDelayInput, "projectId" | "activityId">;

export const possibleDelaysApi = {
  list: (projectId: string, status?: PossibleDelayStatus) =>
    api.get<PossibleDelay[]>(`/projects/${projectId}/possible-delays`, { params: status ? { status } : undefined }).then((r) => r.data),
  confirm: (projectId: string, id: string, body: ConfirmDelayBody) =>
    api.post<PossibleDelay>(`/projects/${projectId}/possible-delays/${id}/confirm`, body).then((r) => r.data),
  dismiss: (projectId: string, id: string) =>
    api.post<PossibleDelay>(`/projects/${projectId}/possible-delays/${id}/dismiss`).then((r) => r.data),
};
