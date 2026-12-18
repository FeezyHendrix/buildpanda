export interface MemberProject {
  id: string;
  name: string;
  organization_id: string | null;
  owner_id: string | null;
}

/** A company member who could be added to a project: not on it yet, and not an owner or admin. */
export interface MemberCandidate {
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
}

export interface MemberRow {
  user_id: string;
  name: string | null;
  email: string;
  role: string;
  grants: Record<string, string[]> | null;
}

export interface ProjectMember {
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
  /** Null while they have what their company role allows. */
  grants: Record<string, string[]> | null;
}

/** What the access editor starts from: their adjusted access, or what their company role gives on a project. */
export interface MemberAccess {
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
  /** Null while they have what their company role allows. */
  grants: Record<string, string[]> | null;
  rolePermissions: Record<string, string[]>;
}

export interface MembersDeps {
  invalidateAccess(userId: string): Promise<void>;
  notifyAdded(userId: string, project: MemberProject, actorName: string): Promise<void>;
  /** What this person's company role allows on a company project. */
  rolePermissions(userId: string, organizationId: string): Promise<Record<string, string[]>>;
  notifyAccessChanged(userId: string, project: MemberProject, actorName: string): Promise<void>;
  notifyRemoved(userId: string, project: MemberProject, actorName: string): Promise<void>;
}
