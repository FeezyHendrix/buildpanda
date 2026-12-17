import api from "./client";

export const PROGRESS_METHODS = ["ai_log", "quantity", "hours"] as const;
export type ProgressMethod = (typeof PROGRESS_METHODS)[number];
export type ProgressSource = "panda_ai" | "quantity" | "hours" | "manual";

/** One change to an activity's percentage, with where it came from. */
export interface ProgressEvent {
  id: string;
  activityId: string;
  activityName: string | null;
  source: ProgressSource;
  percentBefore: number;
  percentAfter: number;
  quantityDone: number | null;
  logDate: string | null;
  evidence: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface ProgressSettings {
  method: ProgressMethod;
  updatedAt: string | null;
  updatedByName: string | null;
  events: ProgressEvent[];
}

export const activityProgressApi = {
  get: (projectId: string) => api.get<ProgressSettings>(`/projects/${projectId}/activity-progress`).then((r) => r.data),
  setMethod: (projectId: string, method: ProgressMethod) =>
    api.put<ProgressSettings>(`/projects/${projectId}/activity-progress`, { method }).then((r) => r.data),
  history: (projectId: string, activityId: string) =>
    api.get<ProgressEvent[]>(`/projects/${projectId}/activities/${activityId}/progress-history`).then((r) => r.data),
};
