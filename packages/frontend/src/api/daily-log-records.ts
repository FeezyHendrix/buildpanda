import api from "./client";

export type EscalationPriority = "normal" | "urgent";
export type EscalationStatus = "open" | "resolved";

/** A person who came to site that day, listed with an entry. */
export interface DailyLogVisitor {
  id: string;
  name: string;
  company: string | null;
  purpose: string | null;
  timeIn: string | null;
  timeOut: string | null;
}

/** An issue raised above site level, written as its own item, open until someone resolves it with a note. */
export interface DailyLogEscalation {
  id: string;
  entryId: string;
  logDate: string;
  title: string;
  details: string | null;
  priority: EscalationPriority;
  escalatedToId: string | null;
  escalatedToName: string | null;
  raisedById: string | null;
  raisedByName: string;
  status: EscalationStatus;
  resolution: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface VisitorDraft {
  name: string;
  company: string | null;
  purpose: string | null;
  timeIn: string | null;
  timeOut: string | null;
}

export interface EscalationDraft {
  title: string;
  details: string | null;
  priority: EscalationPriority;
  /** Empty sends it to the project's managers. */
  escalatedToId: string | null;
}

export interface EscalationRecipient {
  id: string;
  name: string;
}

export const dailyLogRecordsApi = {
  escalations: (projectId: string, status?: EscalationStatus) =>
    api.get<DailyLogEscalation[]>(`/projects/${projectId}/daily-log-escalations`, { params: status ? { status } : undefined }).then((r) => r.data),
  recipients: (projectId: string) =>
    api.get<EscalationRecipient[]>(`/projects/${projectId}/daily-log-escalations/recipients`).then((r) => r.data),
  resolve: (projectId: string, escalationId: string, resolution: string) =>
    api.post<DailyLogEscalation>(`/projects/${projectId}/daily-log-escalations/${escalationId}/resolve`, { resolution }).then((r) => r.data),
};
