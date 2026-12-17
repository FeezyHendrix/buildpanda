import { ContentText } from "@/components/rich-text/rich-content";
import Ionicons from "@/components/atoms/icon";
import { memo, useState } from "react";
import { Linking } from "@/platform/browser";
import type { Message } from "@/api/messaging";
import { Spinner, Text } from "@/components/atoms";
import { ICON_BRAND } from "@/constants/colors";
import { API_BASE_URL } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
function Attachment({ file }: {
    file: Message["attachments"][number];
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function open() {
        setBusy(true);
        setError("");
        try {
            {
                await Linking.openURL(`${API_BASE_URL}/files/${encodeURIComponent(file.fileId)}/download`);
            }
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : "Couldn’t open this attachment.");
        }
        finally {
            setBusy(false);
        }
    }
    return <div className="field-stack"><button role="button" aria-label={`Open attachment ${file.name}`} disabled={busy} onClick={() => { void open(); }} className="mt-2 min-h-11 flex-row items-center gap-2 border border-primary-100 bg-surface px-3 py-2" type="button">
    {busy ? <Spinner size="xs"/> : <Ionicons name="attach-outline" size={18} color={ICON_BRAND}/>}<Text tone="brand" className="shrink text-sm">{file.name}</Text>
  </button>{error ? <Text tone="danger" className="pt-1 text-xs">{error}</Text> : null}</div>;
}
export const MessageBubble = memo(function MessageBubble({ message, ownerId, showAuthor = true, onReply }: {
    message: Message;
    ownerId: string | undefined;
    /** False when the message before it came from the same person. */
    showAuthor?: boolean;
    onReply?: (message: Message) => void;
}) {
    const mine = message.authorId === ownerId;
    return (<div className={cn("flex max-w-[84%] flex-col", showAuthor ? "pt-4" : "pt-1.5", mine ? "items-end self-end" : "items-start self-start")}>
      {showAuthor && !mine ? <span className="pb-1 text-sm font-medium text-ink-muted">{message.authorName || "Teammate"}</span> : null}
      <div className={cn("flex min-w-0 max-w-full flex-col px-3.5 py-2.5", mine ? "bg-primary-100" : "border border-line bg-surface")}>
        {message.deletedAt ? <Text tone="secondary" className="text-sm italic">Message deleted</Text> : <>
          {message.quotedMessage ? <div className="mb-2 bg-surface-alt px-3 py-2 text-sm"><span className="font-semibold">{message.quotedMessage.authorName || "Teammate"}</span><p className="line-clamp-3 text-ink-muted">{message.quotedMessage.deleted ? "Message deleted" : message.quotedMessage.body}</p></div> : null}
          {message.body ? <ContentText selectable className="break-words text-base leading-6" value={message.body}/> : null}
          {(message.attachments ?? []).map((file) => <Attachment key={file.fileId} file={file}/>)}
          {message.resolvedReferences?.map((reference) => <span key={`${reference.type}:${reference.id}`} className="pt-2 text-sm font-medium text-primary-700">{reference.restricted ? "Restricted project record" : reference.title || "Project record"}</span>)}
          {message.reactions?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{message.reactions.map((reaction) => <span key={reaction.emoji} className="rounded-full border border-line bg-surface px-2 py-0.5 text-sm">{reaction.emoji} {reaction.count}</span>)}</div> : null}
        </>}
      </div>
      <div className="flex min-h-7 items-center gap-1 text-xs text-ink-muted">
        <span>{timeFormatter.format(new Date(message.createdAt))}{message.editedAt ? " · Edited" : ""}{mine && message.readAt ? " · Read" : ""}</span>
        {onReply ? <button type="button" aria-label={`Reply to ${message.authorName || "message"}`} onClick={() => onReply(message)} className="relative min-h-7 px-2 text-sm font-semibold text-primary-500 after:absolute after:-inset-y-2 after:inset-x-0 active:opacity-60">{message.replyCount ? `${message.replyCount} ${message.replyCount === 1 ? "reply" : "replies"}` : "Reply"}</button> : null}
      </div>
    </div>);
});
