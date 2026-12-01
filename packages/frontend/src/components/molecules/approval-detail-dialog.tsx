import { DIALOG_BACKDROP, DIALOG_POPUP_MOTION, DIALOG_TITLE } from "@/components/atoms/dialog-motion";
import { ContentText, RichContent } from "@/components/molecules/rich-content";
import { ImageTextarea } from "@/components/molecules/image-textarea";
import { QueryError } from "./query-error";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useState } from "react";
import { formatShortDate } from "@/lib/formatters";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { INPUT_BASE_CLASS } from "@/components/atoms/input";
import {
  useAddApprovalComment,
  useApproval,
  useResubmitApproval,
  useUpdateApproval,
} from "@/hooks/use-approvals";
import { RichTextField } from "@/components/molecules/rich-text-field";
import { htmlFromPlainText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { useSession } from "@/stores/auth";
import type { ApprovalStatus } from "@/lib/project-types";

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; tone: "neutral" | "success" | "danger" | "warning" }
> = {
  Pending: { label: "Pending", tone: "neutral" },
  Approved: { label: "Approved", tone: "success" },
  Rejected: { label: "Rejected", tone: "danger" },
  Resubmit: { label: "Resubmit", tone: "warning" },
};

const DECISION_TOAST: Record<ApprovalStatus, string> = {
  Pending: "Approval reopened",
  Approved: "Approval approved",
  Rejected: "Approval rejected",
  Resubmit: "Resubmission requested",
};

function formatWhen(value: string): string {
  return formatShortDate(value) || value;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  approvalId: string | null;
}

function ApprovalDetailDialog({ open, onOpenChange, projectId, approvalId }: Props) {
  const { data: approval, isLoading, error, refetch } = useApproval(projectId, approvalId ?? undefined);
  const updateApproval = useUpdateApproval();
  const resubmitApproval = useResubmitApproval();
  const addComment = useAddApprovalComment();
  const { data: session } = useSession();
  const isRequester = Boolean(approval && session?.user?.id && approval.submittedById === session.user.id);
  const [response, setResponse] = useState("");
  const [responseHtml, setResponseHtml] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    setResponse(approval?.response ?? "");
    setResponseHtml(approval?.responseHtml ?? htmlFromPlainText(approval?.response ?? ""));
  }, [approval?.response, approval?.responseHtml, approvalId]);

  function decide(status: ApprovalStatus): void {
    if (!approvalId || updateApproval.isPending) return;
    if ((status === "Rejected" || status === "Resubmit") && !response.trim()) {
      toast("Add a decision note so the requester knows what to change.");
      return;
    }
    updateApproval.mutate(
      { projectId, approvalId, status, response: response.trim() || null, responseHtml: responseHtml || null },
      {
        onSuccess: () => {
          toast(DECISION_TOAST[status], "success");
          onOpenChange(false);
        },
        onError: () => toast("Could not record the decision"),
      },
    );
  }

  function submitComment(): void {
    if (!approvalId || !comment.trim()) return;
    addComment.mutate({ projectId, approvalId, body: comment.trim() }, { onSuccess: () => setComment("") });
  }

  const decided = approval && (approval.status === "Approved" || approval.status === "Rejected");
  // The server says whether this viewer may decide, with the same rule PATCH enforces.
  const mayDecide = approval?.viewerCanDecide ?? false;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={cn(DIALOG_BACKDROP, "z-50")} />
        <Dialog.Popup
          className={cn(
            "fixed left-1/2 top-visible-center z-50 flex max-h-[min(85vh,calc(var(--vv-height,100dvh)-2rem))] w-[min(580px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col",
            DIALOG_POPUP_MOTION,
            "overflow-hidden rounded-lg border border-line-hair bg-white shadow-lg outline-none",
          )}
        >
          {error ? <QueryError error={error} retry={refetch} noun="approval" /> : isLoading || !approval ? (
            <div className="p-8 text-center text-sm text-ink-muted">Loading…</div>
          ) : (
            <>
              <header className="px-6 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={APPROVAL_STATUS_META[approval.status].tone} size="sm">
                    {APPROVAL_STATUS_META[approval.status].label}
                  </Badge>
                  {approval.category && <Badge tone="neutral" size="sm">{approval.category}</Badge>}
                  {approval.requestedReviewerName && (
                    <Badge tone="info" size="sm">For {approval.requestedReviewerName}</Badge>
                  )}
                  {approval.dueDate && (
                    <span className="text-xs text-ink-muted">Needed by {formatWhen(approval.dueDate)}</span>
                  )}
                </div>
                <Dialog.Title className={cn(DIALOG_TITLE, "mt-2")}>
                  {approval.title}
                </Dialog.Title>
                {approval.description && (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink-muted"><ContentText value={approval.description} /></p>
                )}
              </header>

              <div className="mt-4 flex-1 overflow-y-auto border-t border-line-hair px-6 py-4">
                <p className="text-xs font-medium uppercase text-ink-muted">
                  {decided ? `Decision · ${APPROVAL_STATUS_META[approval.status].label}` : "Decision"}
                </p>
                {decided && approval.response ? (
                  <div className="mt-2 rounded-lg bg-surface-alt p-3">
                    {approval.responseHtml ? (
                      <RichContent
                        className="prose prose-sm max-w-none text-sm text-ink [&_img]:max-h-64 [&_img]:rounded"
                        html={approval.responseHtml}
                      />
                    ) : (
                      <p className="whitespace-pre-wrap text-sm text-ink"><ContentText value={approval.response} /></p>
                    )}
                    {approval.reviewedByName && (
                      <p className="mt-1 text-xs text-ink-muted">
                        {approval.reviewedByName}
                        {approval.reviewedAt ? ` · ${formatWhen(approval.reviewedAt)}` : ""}
                      </p>
                    )}
                  </div>
                ) : null}
                {mayDecide ? (
                  <div className="mt-2 flex flex-col gap-2">
                    <RichTextField
                      label="Decision note"
                      value={responseHtml}
                      onChange={setResponseHtml}
                      onChangeText={setResponse}
                      projectId={projectId}
                      placeholder="Explain any changes or rejection; a note is optional when approving."
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="primary" size="md" loading={updateApproval.isPending} onClick={() => decide("Approved")}>
                        {approval.status === "Approved" ? "Approved" : "Approve"}
                      </Button>
                      <Button type="button" variant="secondary" size="md" loading={updateApproval.isPending} onClick={() => decide("Resubmit")}>
                        Request changes
                      </Button>
                      <Button type="button" variant="secondary" size="md" className="text-negative-500" loading={updateApproval.isPending} onClick={() => decide("Rejected")}>
                        {approval.status === "Rejected" ? "Rejected" : "Reject"}
                      </Button>
                    </div>
                    {decided && (
                      <p className="text-xs text-ink-muted">This approval is {APPROVAL_STATUS_META[approval.status].label.toLowerCase()}. Choosing a different outcome updates the decision.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted">
                    {approval.status === "Resubmit" ? "Changes requested. The requester should revise this submission before another review." : !decided && approval.requestedReviewerName
                      ? `Awaiting a decision from ${approval.requestedReviewerName}.`
                      : decided
                        ? "This decision has been recorded."
                        : "You do not have permission to decide this approval."}
                  </p>
                )}

                {approval.status === "Resubmit" && isRequester ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    className="mt-3"
                    loading={resubmitApproval.isPending}
                    onClick={() =>
                      resubmitApproval.mutate(
                        { projectId, approvalId: approval.id },
                        { onSuccess: () => toast("Sent back for review", "success"), onError: () => toast("Could not resubmit") },
                      )
                    }
                  >
                    Resubmit for review
                  </Button>
                ) : null}

                {approval.revisions.length > 1 ? (
                  <>
                    <p className="mt-5 text-xs font-medium uppercase text-ink-muted">Revisions</p>
                    <ol className="mt-2 flex flex-col gap-2">
                      {approval.revisions.map((r) => (
                        <li key={r.revision} className="rounded-lg bg-surface-alt p-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-ink">
                              Revision {r.revision}
                              {r.revision === approval.revision ? " (current)" : ""}
                            </span>
                            <span className="text-xs text-ink-muted">{formatWhen(r.submittedAt)}</span>
                          </div>
                          {r.attachments.length > 0 ? (
                            <p className="mt-1 text-xs text-ink-muted">{r.attachments.map((a) => a.fileName).join(", ")}</p>
                          ) : null}
                          {r.decision ? (
                            <p className="mt-1 text-xs text-ink-muted">
                              {APPROVAL_STATUS_META[r.decision].label}
                              {r.decisionNote ? ` — ${r.decisionNote}` : ""}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : null}

                <p className="mt-5 text-xs font-medium uppercase text-ink-muted">
                  Discussion ({approval.comments.length})
                </p>
                {approval.comments.length === 0 ? (
                  <p className="py-3 text-sm text-ink-muted">No comments yet.</p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-3">
                    {approval.comments.map((c) => (
                      <li key={c.id} className="rounded-lg bg-surface-alt p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-ink">{c.authorName}</span>
                          <span className="text-xs text-ink-muted">{formatWhen(c.createdAt)}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted"><ContentText value={c.body} /></p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <footer className="flex items-center gap-2 border-t border-line-hair px-6 py-4">
                <ImageTextarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={1}
                  placeholder="Add a comment…"
                  className={cn(INPUT_BASE_CLASS, "min-h-[40px] flex-1 px-3 py-2")}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={!comment.trim()} loading={addComment.isPending}
                  onClick={submitComment}
                >
                  Send
                </Button>
                <Dialog.Close
                  render={
                    <Button type="button" variant="secondary" size="md">
                      Close
                    </Button>
                  }
                />
              </footer>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

ApprovalDetailDialog.displayName = "ApprovalDetailDialog";

export { ApprovalDetailDialog };
