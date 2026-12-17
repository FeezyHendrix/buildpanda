import { ApiError, request } from "@/api/client";
import { currentFieldSession, refreshFieldSession, requireFieldSignIn } from "@/api/session";

export interface Project {
  id: string;
  name: string;
  address: string;
  status: string;
  progressPercent: number;
  /** ISO code expenses and costs are recorded in, e.g. NGN. */
  currency?: string;
}

// `invited` adds projects in other companies the person was invited onto; without
// it an outside site agent had no project to pick in Field Tools.
export const projectsApi = {
  async list() {
    const initial = currentFieldSession();
    try {
      return await request<Project[]>("/projects?invited=true");
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || !initial) throw error;
      const active = currentFieldSession()?.session;
      if (active?.id !== initial.session.id ||
        active.activeOrganizationId !== initial.session.activeOrganizationId) throw error;

      const refreshed = await refreshFieldSession();
      if (!refreshed) {
        requireFieldSignIn(initial);
        throw error;
      }
      if (refreshed.user.id !== initial.user.id ||
        refreshed.session.activeOrganizationId !== initial.session.activeOrganizationId) throw error;

      try {
        return await request<Project[]>("/projects?invited=true");
      } catch (retryError) {
        if (retryError instanceof ApiError && retryError.status === 401) {
          requireFieldSignIn(refreshed);
        }
        throw retryError;
      }
    }
  },

  detail: (id: string) => request<Project>(`/projects/${id}`),
};
