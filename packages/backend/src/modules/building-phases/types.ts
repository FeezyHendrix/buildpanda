export interface BuildingPhaseRow { id: string; project_id: string; building_id: string | null; name: string; sort_order: number; created_by_id: string | null; stage_count?: string; progress?: string; done?: string; active?: string }
export interface BuildingPhase { id: string; projectId: string; buildingId: string | null; name: string; sortOrder: number; stageCount: number; progressPercent: number; status: "Completed" | "In Progress" | "Not started" }
export interface BuildingPhaseInput { name: string; buildingId?: string | null }
export interface BuildingPhaseDeps { buildingBelongs: (projectId: string, buildingId: string) => Promise<boolean> }
