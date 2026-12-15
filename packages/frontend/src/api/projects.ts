import api from "./client";

export interface ProjectPageQuery {
  q?: string;
  createdFrom?: string;
  createdTo?: string;
  sort?: "recent" | "name_asc" | "name_desc" | "newest" | "oldest";
  page?: number;
  pageSize?: number;
}
import type { AiUpdateCadence, Currency, Project } from "@/lib/project-types";

export interface ProjectTemplateSummary {
  id: string;
  projectType: "build" | "renovate";
  name: string;
  description: string;
  stageCount: number;
  phaseCount?: number;
  phases?: { name: string; sortOrder: number; durationWeeks: number; stages: { name: string; durationWeeks: number }[] }[];
  taskCount: number;
  totalWeeks: number;
  /** Shortest and longest realistic duration; the card shows "46 - 138 Weeks" once the API sends them. */
  minWeeks?: number;
  maxWeeks?: number;
  stages: Array<{ name: string; durationWeeks: number; dateRange: string }>;
}

export interface CreateProjectInput {
  startDate?: string; endDate?: string; phases?: { name: string; sortOrder?: number; stages: { name: string; startDate?: string | null; targetDate?: string | null }[] }[];
  title: string;
  projectType: string;
  templateId?: string;
  location: {
    country?: string;
    state: string;
    city: string;
    ownsLand: boolean;
  };
  details: {
    buildingType: string;
    currency: Currency;
    budgetMin: number;
    budgetMax: number;
    timeline: string;
    fundingMethod: string;
  };
  management: {
    involvementLevel: string;
    riskOptions: string[];
  };
}

export interface UpdateProjectBudgetInput {
  budgetMin: number;
  budgetMax: number;
  currency?: Currency;
}

export const projectsApi = {
  list: () => api.get<Project[]>("/projects").then((r) => r.data),

  page: (query: ProjectPageQuery) =>
    api
      .get<{ items: Project[]; total: number; page: number; pageSize: number }>("/projects", { params: { page: 1, ...query } })
      .then((r) => r.data),
  
  detail: (id: string) => api.get<Project>(`/projects/${id}`).then((r) => r.data),
  
  templates: () => api.get<ProjectTemplateSummary[]>("/project-templates").then((r) => r.data),
  
  create: (input: CreateProjectInput) => api.post<Project>("/projects", input).then((r) => r.data),
  
  delete: (id: string) => api.delete(`/projects/${id}`).then((r) => r.data),
  
  updateBudget: (id: string, input: UpdateProjectBudgetInput) => api.patch<Project>(`/projects/${id}/budget`, input).then((r) => r.data),

  updateCurrency: (id: string, currency: string) => api.patch<Project>(`/projects/${id}/currency`, { currency }).then((r) => r.data),

  settings: (id: string) => api.get<ProjectSettings>(`/projects/${id}/settings`).then((r) => r.data),

  profile: (id: string) => api.get<ProjectProfile>(`/projects/${id}/settings`).then((r) => r.data),

  updateProfile: (id: string, input: UpdateProjectProfileInput) =>
    api.patch<ProjectProfile>(`/projects/${id}/settings`, input).then((r) => r.data),

  updateSettings: (id: string, input: ProjectSettings) => api.put<ProjectSettings>(`/projects/${id}/settings`, input).then((r) => r.data),
};

export interface ProjectSettings {
  aiUpdateCadence: AiUpdateCadence;
}

export const PROJECT_TYPE_CODES = ["building", "renovation", "civil", "other"] as const;
export type ProjectTypeCode = (typeof PROJECT_TYPE_CODES)[number];

/**
 * The contract frame and the working calendar. Every "working days missed",
 * duration and EOT figure on the dashboards measures against these, and before
 * this there was no way to state any of them (findings #14, #33).
 */
export interface ProjectProfile {
  name: string;
  address: string;
  startDate: string | null;
  completionDate: string | null;
  revisedCompletionDate: string | null;
  clientName: string | null;
  contractorEntity: string | null;
  projectType: ProjectTypeCode | null;
  /** Day-of-week numbers the site works (0 = Sunday … 6 = Saturday). */
  workingDays: number[];
  /** `yyyy-mm-dd` dates the site is closed. */
  holidays: string[];
  aiUpdateCadence: AiUpdateCadence;
}

export type UpdateProjectProfileInput = Partial<Omit<ProjectProfile, "aiUpdateCadence">>;
