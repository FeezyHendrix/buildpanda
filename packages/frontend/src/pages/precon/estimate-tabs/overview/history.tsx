import { useState } from "react";
import { ContentText } from "@/components/molecules/rich-content";
import { ImageTextarea } from "@/components/molecules/image-textarea";
import { Button } from "@/components/atoms/button";
import { INPUT_CLASS } from "@/components/atoms/input";
import { usePostComment, useProposalComments, useProposalWorkspace } from "@/hooks/use-proposals";
import { formatActivityTimestamp } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { tenderEventWords, type EventTone } from "./event-words";

const EVENT_LABELS: Record<string, { label: string; tone: EventTone }> = {
  created: { label: "Estimate opened", tone: "neutral" },
  estimate_drafted: { label: "Estimate drafted", tone: "info" },
  estimate_sent: { label: "Estimate sent to client", tone: "info" },
  client_viewed: { label: "Client opened the proposal", tone: "neutral" },
  client_accepted: { label: "Client accepted the proposal", tone: "success" },
  client_declined: { label: "Client declined the proposal", tone: "danger" },
  client_change_requested: { label: "Client requested changes", tone: "warning" },
  converted: { label: "Converted to construction project", tone: "success" },
};

const EVENT_DOT: Record<EventTone, string> = {
  neutral: "bg-grey-300",
  info: "bg-primary-500",
  success: "bg-success-500",
  warning: "bg-warning-400",
  danger: "bg-error-400",
};

const HIDDEN_META = new Set(["ip", "userAgent", "estimateId", "pdfHash", "snapshotFileId"]);

/** "changeNote" and "change_note" both read as "Change note". */
function readableKey(key: string): string {
  const words = key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function eventDetail(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const parts = Object.entries(metadata as Record<string, unknown>)
    .filter(([key, value]) => value != null && !HIDDEN_META.has(key))
    .map(([key, value]) => `${readableKey(key)}: ${String(value)}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

type Entry =
  | { kind: "event"; id: string; at: string; label: string; tone: EventTone; detail: string | null }
  | { kind: "note"; id: string; at: string; author: string; body: string };

// What the client did and what the team wrote are one history, newest first.
// The note box sits on top, so a new note lands right under it.
export function OverviewHistory({ proposalId }: { proposalId: string }) {
  const { data } = useProposalWorkspace(proposalId);
  const { data: comments = [] } = useProposalComments(proposalId);
  const postComment = usePostComment(proposalId);
  const [body, setBody] = useState("");

  const estimate = data?.estimate ?? null;
  const events = data?.events ?? [];
  const views = events.filter((event) => event.type === "client_viewed");
  const lastViewed = views.reduce<string | null>((latest, v) => (!latest || v.createdAt > latest ? v.createdAt : latest), null);

  const entries: Entry[] = [
    ...events.map((event): Entry => {
      const tender = tenderEventWords(event.type, event.metadata);
      if (tender) return { kind: "event", id: event.id, at: event.createdAt, ...tender };
      const meta = EVENT_LABELS[event.type] ?? { label: readableKey(event.type), tone: "neutral" as const };
      return { kind: "event", id: event.id, at: event.createdAt, label: meta.label, tone: meta.tone, detail: eventDetail(event.metadata) };
    }),
    ...comments.map((c): Entry => ({ kind: "note", id: c.id, at: c.createdAt, author: c.authorName, body: c.body })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  async function handleSend() {
    const trimmed = body.trim();
    if (!trimmed) return;
    await postComment.mutateAsync(trimmed);
    setBody("");
  }

  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <h2 className="text-caption-l font-semibold text-ink">Activity</h2>

      {estimate?.acceptedAt ? (
        <p className="border border-success-200 bg-success-50 px-4 py-3 text-caption-l text-ink">
          <span className="font-semibold">Signed by {estimate.acceptedByName ?? "the client"}</span>
          <span className="text-ink-subtle">
            {" "}on {formatActivityTimestamp(estimate.acceptedAt)}
            {estimate.acceptedIp ? `, from ${estimate.acceptedIp}` : ""}
            {estimate.acceptedPdfHash ? `. Document ${estimate.acceptedPdfHash.slice(0, 16)}` : ""}
          </span>
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <ImageTextarea
          rows={2}
          aria-label="Internal note"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a note for your team. The client does not see it."
          className={cn(INPUT_CLASS, "h-auto min-h-16 resize-none py-3")}
        />
        {postComment.isError ? (
          <p role="alert" className="text-caption-m text-error-400">The note was not saved. Try again.</p>
        ) : null}
        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={handleSend} disabled={!body.trim()} loading={postComment.isPending}>
            Add note
          </Button>
        </div>
      </div>

      {views.length > 0 && lastViewed ? (
        <p className="text-caption-m text-ink-muted">
          The client opened this proposal {views.length} time{views.length === 1 ? "" : "s"}, last on {formatActivityTimestamp(lastViewed)}.
        </p>
      ) : null}

      <ol className="flex flex-col border-t border-line-hair">
        {entries.map((entry) => (
          <li key={`${entry.kind}-${entry.id}`} className="flex items-baseline justify-between gap-4 border-b border-line-hair py-3">
            {entry.kind === "event" ? (
              <div className="flex min-w-0 items-baseline gap-2.5">
                <span aria-hidden="true" className={cn("size-2 shrink-0 translate-y-[-1px] rounded-full", EVENT_DOT[entry.tone])} />
                <div className="min-w-0">
                  <p className="text-caption-l font-medium text-ink">{entry.label}</p>
                  {entry.detail ? <p className="text-caption-m text-ink-muted">{entry.detail}</p> : null}
                </div>
              </div>
            ) : (
              <div className="min-w-0 pl-4.5">
                <p className="text-caption-m font-medium text-ink-muted">{entry.author} wrote</p>
                <p className="mt-0.5 whitespace-pre-line text-caption-l text-ink"><ContentText value={entry.body} /></p>
              </div>
            )}
            <time dateTime={entry.at} className="shrink-0 text-caption-m tabular-nums text-ink-muted">
              {formatActivityTimestamp(entry.at)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}
OverviewHistory.displayName = "OverviewHistory";
