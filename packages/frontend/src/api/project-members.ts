import api from "./client";

/** Someone already in the company who can be added to the project. */
export interface MemberCandidate {
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
}

/** A company member's access on one project: their adjustment, if any, and what their company role gives. */
export interface MemberAccess {
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
  /** Null while they have what their company role allows. */
  grants: Record<string, string[]> | null;
  rolePermissions: Record<string, string[]>;
}

export const projectMembersApi = {
  candidates: (projectId: string) =>
    api.get<MemberCandidate[]>(`/projects/${projectId}/members/candidates`).then((r) => r.data),
  add: (projectId: string, userIds: string[]) =>
    api.post<{ added: number }>(`/projects/${projectId}/members`, { userIds }).then((r) => r.data),
  remove: (projectId: string, userId: string) =>
    api.delete(`/projects/${projectId}/members/${userId}`).then((r) => r.data),
  access: (projectId: string, userId: string) =>
    api.get<MemberAccess>(`/projects/${projectId}/members/${userId}/access`).then((r) => r.data),
  adjust: (projectId: string, userId: string, grants: Record<string, string[]> | null) =>
    api.patch(`/projects/${projectId}/members/${userId}`, { grants }).then((r) => r.data),
};
