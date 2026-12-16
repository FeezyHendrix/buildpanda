import { Card, PendingBadge, Spinner, Text } from "@/components/atoms";
import { Section } from "@/components/molecules/list-row";
import { AudioPlayer } from "@/components/molecules/audio-player";
import { RichContent } from "@/components/rich-text/rich-content";
import type { Db } from "@/db/client";
import type { UpdateCommentRow } from "@/db/schema";
import { useUpdateComments } from "@/hooks/use-update-comments";
import { useUpdateAudio } from "@/hooks/use-update-audio";
import { formatDateTime } from "@/lib/dates";
import { features } from "@/lib/feature-access";
import { useProjectAccess } from "@/lib/project-access-provider";
import { CommentComposer } from "./comment-composer";
function CommentAudio({ comment }: {
    comment: UpdateCommentRow;
}) {
    const audio = useUpdateAudio(comment);
    return audio.uri ? <AudioPlayer key={audio.key} uri={audio.uri} durationSeconds={comment.audioDurationSeconds ?? 0}/> :
        <Text tone="secondary" className="bg-surface-alt p-3 text-sm">{audio.error || "Loading voice note…"}</Text>;
}
export function CommentThread({ db, projectId, updateId }: {
    db: Db;
    projectId: string;
    updateId: string;
}) {
    const comments = useUpdateComments(db, projectId, updateId);
    const access = useProjectAccess();
    return <div className="flex flex-col gap-4">
    <Section title="Comments" action={<button type="button" onClick={() => void comments.refresh()} disabled={comments.refreshing} className="-mr-2 min-h-11 px-2 text-sm font-semibold text-primary-500 active:opacity-60 disabled:text-ink-muted">{comments.refreshing ? "Refreshing…" : "Refresh"}</button>}>
      {comments.error ? <p role="alert" className="pb-3 text-sm text-error-500">{comments.error}</p> : null}
      {comments.isPending ? <Spinner /> : <Card>
        {comments.data.length === 0 ? <p className="px-4 py-5 text-sm text-ink-muted">No comments yet.</p> : comments.data.map((comment) => <article key={comment.id} className="flex flex-col gap-1 px-4 py-3.5">
          <header className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{comment.authorName}</span>
            <span className="shrink-0 text-sm text-ink-muted">{comment.isPendingSync ? <PendingBadge /> : formatDateTime(comment.createdAt)}</span>
          </header>
          {comment.body || comment.bodyHtml ? <RichContent html={comment.bodyHtml} text={comment.body} projectId={projectId}/> : null}
          {comment.audioFileId || comment.stagedAudioUri ? <CommentAudio key={`${comment.id}:${access.generation}`} comment={comment}/> : null}
        </article>)}
      </Card>}
    </Section>
    {access.status === "loading" || access.allows(features.updates.actions.comment) ? <CommentComposer key={projectId} projectId={projectId} updateId={updateId} onPost={comments.add}/> : null}
  </div>;
}
