import type { AuthorizationRequest } from "../../lib/authorization-request.ts";

export interface AccessComputationRequest extends AuthorizationRequest {
  user?: { id: string } | null;
}

export const PARTICIPANT_STATUSES = ["invited", "active", "revoked"] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

export const PARTICIPANT_SIDES = ["client", "contractor", "consultant"] as const;
export type ParticipantSide = (typeof PARTICIPANT_SIDES)[number];

/** Free-form: a starter preset name ("resident_engineer") or a custom label. */
export type ParticipantRole = string;

export interface ParticipantRow {
  id: string;
  project_id: string;
  user_id: string | null;
  email: string;
  role: ParticipantRole;
  side: ParticipantSide | null;
  status: ParticipantStatus;
  invited_by_id: string | null;
  invite_token: string | null;
  invite_expires_at: string | null;
  name?: string | null;
  permissions: Record<string, string> | null;
  grants: Record<string, string[]> | null;
  created_at: string;
  updated_at: string;
}

export interface TeamEntry {
  id: string;
  projectId: string;
  userId: string | null;
  name: string | null;
  email: string;
  role: ParticipantRole | "owner";
  /** Which side of the contract they sit on; null until recorded. */
  side: ParticipantSide | null;
  /**
   * "invited" people are assignable — ball-in-court, task assignee, inspector —
   * before they accept. Work is handed to a person, not to a login.
   */
  status: ParticipantStatus;
  permissions: Record<string, string>;
  grants: Record<string, string[]> | null;
  /**
   * The personal link of a pending invite, for sharing outside email. Sent only
   * to people who may manage the team. Only the invited email can accept it.
   */
  inviteUrl?: string | null;
  /** "workspace" for a member of the company's workspace: on every company project through their role. */
  source?: "workspace";
  /** A company member added to this project, as opposed to an owner or admin who sees every project. */
  addedToProject?: boolean;
  createdAt: string;
}

export interface InviteParticipantBody {
  email: string;
  name?: string;
  role?: ParticipantRole;
  side?: ParticipantSide;
  permissions?: Record<string, string>;
  grants?: Record<string, string[]>;
}

export interface UpdateParticipantBody {
  role?: ParticipantRole;
  side?: ParticipantSide;
  status?: ParticipantStatus;
  permissions?: Record<string, string>;
  grants?: Record<string, string[]>;
}
