import api from "./client";
export interface BuildingPhase { id: string; projectId: string; buildingId: string | null; name: string; sortOrder: number; stageCount: number; progressPercent: number; status: "Completed" | "In Progress" | "Not started" }
export const buildingPhasesApi = {
  list: (projectId: string, buildingId?: string) => api.get<BuildingPhase[]>(`/projects/${projectId}/building-phases`, { params: { buildingId } }).then((r) => r.data),
  create: (projectId: string, body: { name: string; buildingId?: string }) => api.post<BuildingPhase>(`/projects/${projectId}/building-phases`, body).then((r) => r.data),
  rename: (projectId: string, phaseId: string, name: string) => api.patch<BuildingPhase>(`/projects/${projectId}/building-phases/${phaseId}`, { name }).then((r) => r.data),
  remove: (projectId: string, phaseId: string) => api.delete(`/projects/${projectId}/building-phases/${phaseId}`),
};
