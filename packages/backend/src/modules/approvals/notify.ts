import type { DocumentsService } from "../documents/service.ts";
import type { FilesService } from "../files/service.ts";
import type { NotificationsService } from "../notifications/service.ts";

export interface ApprovalsDeps {
  notifications?: Pick<NotificationsService, "notify">;
  files?: Pick<FilesService, "findRows" | "presignViewUrl" | "sniffMimeType">;
  documents?: Pick<DocumentsService, "resolveVersionFile">;
}

export async function notifyApprovalDecided(
  deps: ApprovalsDeps,
  submitterId: string | null | undefined,
  projectId: string,
  title: string,
  status: string,
  actorId: string,
  approvalId?: string,
): Promise<void> {
  if (!deps.notifications || !submitterId || submitterId === actorId) return;
  await deps.notifications
    .notify(submitterId, "approval_decided", {
      title: status === "Approved" ? "Approval Request approved" : status === "Resubmit" ? "Changes requested on your approval request" : `Approval ${status.toLowerCase()}`,
      body: title,
      projectId,
      ...(approvalId ? { ctaUrl: `/project/${projectId}/approvals?approval=${approvalId}` } : {}),
    })
    .catch(() => undefined);
}

export async function notifyApprovalReviewer(
  deps: ApprovalsDeps,
  reviewerId: string | null | undefined,
  projectId: string,
  title: string,
  actorId: string,
  approvalId?: string,
): Promise<void> {
  if (!deps.notifications || !reviewerId || reviewerId === actorId) return;
  await deps.notifications
    .notify(reviewerId, "approval_requested", {
      title: "An approval needs your decision",
      body: title,
      projectId,
      ...(approvalId ? { ctaUrl: `/project/${projectId}/approvals?approval=${approvalId}` } : {}),
    })
    .catch(() => undefined);
}

/** "Needs your decision", to the named reviewer or to everyone who may decide. */
export async function notifyApprovalRequested(
  deps: ApprovalsDeps,
  recipientIds: string[],
  projectId: string,
  approval: { id: string; title: string; dueDate: string | null; attachmentCount: number; resubmitted?: boolean },
  actorId: string,
): Promise<void> {
  if (!deps.notifications) return;
  const parts = [approval.title];
  if (approval.dueDate) parts.push(`decision needed by ${approval.dueDate.slice(0, 10)}`);
  if (approval.attachmentCount > 0) parts.push(`${approval.attachmentCount} attachment${approval.attachmentCount === 1 ? "" : "s"}`);
  await Promise.all([...new Set(recipientIds)].filter((id) => id !== actorId).map((id) =>
    deps.notifications!
      .notify(id, "approval_requested", {
        title: approval.resubmitted ? "An approval request was resubmitted" : "An approval needs your decision",
        body: parts.join(" · "),
        projectId,
        ctaUrl: `/project/${projectId}/approvals?approval=${approval.id}`,
      })
      .catch(() => undefined)));
}
