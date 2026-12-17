import { Badge, Card, PendingBadge, Spinner } from "@/components/atoms";
import { RichContent } from "@/components/rich-text/rich-content";
import { formatDateTime } from "@/lib/dates";

interface ThreadComment {
    id: string;
    authorName: string | null;
    createdAt: number | string;
    isPendingSync: boolean;
    body: string;
    contentHtml?: string | null;
}

/** The discussion under a record. `officialId` marks the RFI answer that counts. */
export function CommentList({ comments, isPending, officialId, emptyText }: {
    comments: readonly ThreadComment[];
    isPending: boolean;
    officialId?: string | null;
    emptyText: string;
}) {
    if (isPending)
        return <div className="flex justify-center py-8"><Spinner size="md" /></div>;
    return (
        <Card>
            {comments.length === 0 ? <p className="px-4 py-5 text-sm text-ink-muted">{emptyText}</p> : comments.map((comment) => (
                <article key={comment.id} className="flex flex-col gap-1 px-4 py-3.5">
                    <header className="flex items-center gap-2">
                        <span className="min-w-0 truncate text-base font-semibold text-ink">{comment.authorName || "You"}</span>
                        {comment.id === officialId ? <Badge tone="success">Official answer</Badge> : null}
                        <span className="ml-auto shrink-0 text-sm text-ink-muted">{comment.isPendingSync ? <PendingBadge /> : formatDateTime(comment.createdAt)}</span>
                    </header>
                    <RichContent html={comment.contentHtml} text={comment.body} />
                </article>
            ))}
        </Card>
    );
}
CommentList.displayName = "CommentList";
