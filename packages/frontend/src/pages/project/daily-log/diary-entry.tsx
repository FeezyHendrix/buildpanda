import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Badge } from "@/components/atoms/badge";
import { MediaGallery } from "@/components/molecules/media-gallery";
import { RowActionsMenu, type RowActionItem } from "@/components/molecules/row-actions-menu";
import { VoidDailyLogEntryDialog } from "@/components/molecules/void-daily-log-entry-dialog";
import { resolveFileUrl } from "@/hooks/use-files";
import { useVoidDailyLogEntry } from "@/hooks/use-daily-logs";
import type { DailyLogEntry } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { extractDirectSrcs, extractFileIds, formatEntryTime, stripImages } from "./diary-html";
import { EntryRecords } from "./entry-records";

interface DiaryEntryProps {
  projectId: string;
  logDate: string;
  entry: DailyLogEntry;
  userId: string | null;
  userProfession: string | null;
  canVoidEntry: boolean;
  onEditLog: () => void;
}

/**
 * One person's account of the day. A voided entry stays on the page, struck
 * through with who voided it and why: the diary is a record, so nothing is
 * removed from it.
 */
export function DiaryEntry({ projectId, logDate, entry, userId, userProfession, canVoidEntry, onEditLog }: DiaryEntryProps) {
  const [voidOpen, setVoidOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const voidEntry = useVoidDailyLogEntry();
  const [mediaItems, setMediaItems] = useState<{ id: string; url: string; type: "photo" }[]>([]);

  useLayoutEffect(() => {
    if (expanded) return;
    const el = contentRef.current;
    if (!el) return;
    const id = requestAnimationFrame(() => setIsClamped(el.scrollHeight > el.clientHeight));
    return () => cancelAnimationFrame(id);
  }, [entry.bodyHtml, expanded]);

  useEffect(() => {
    if (!entry.bodyHtml) {
      setMediaItems([]);
      return;
    }
    const direct = extractDirectSrcs(entry.bodyHtml).map((url, i) => ({ id: `direct-${i}`, url, type: "photo" as const }));
    const fileIds = extractFileIds(entry.bodyHtml);
    if (fileIds.length === 0) {
      setMediaItems(direct);
      return;
    }
    Promise.all(fileIds.map((id) => resolveFileUrl(id).then((url) => ({ id, url, type: "photo" as const }))))
      .then((resolved) => setMediaItems([...direct, ...resolved]))
      .catch(() => setMediaItems(direct));
  }, [entry.bodyHtml]);

  const canVoid = !entry.voided && (entry.authorId === userId || canVoidEntry);
  const lastVoid = entry.voids.length > 0 ? entry.voids[entry.voids.length - 1]! : null;
  const textHtml = entry.bodyHtml?.trim() ? stripImages(entry.bodyHtml) : "";
  const role = entry.authorId === userId && userProfession ? userProfession : entry.authorRole;

  const actions: RowActionItem[] = [
    { label: "Edit the day's conditions", onSelect: onEditLog },
    ...(canVoid ? [{ label: "Void this entry", tone: "danger" as const, onSelect: () => setVoidOpen(true) }] : []),
  ];

  return (
    <li className="px-6 py-3">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-caption-l">
            <span className={cn("font-semibold text-black-500", entry.voided && "line-through")}>{entry.authorName}</span>
            <span className="text-grey-450">, {role}</span>
            {entry.voided ? (
              <Badge tone="danger" size="sm" className="ml-2 align-middle">
                Voided
              </Badge>
            ) : null}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <time dateTime={entry.createdAt} title={new Date(entry.createdAt).toLocaleString()} className="text-xs tabular-nums text-grey-450">
              {formatEntryTime(entry.createdAt)}
            </time>
            <RowActionsMenu appearance="house" ariaLabel={`Actions for ${entry.authorName}'s entry`} items={actions} />
          </div>
        </div>

        {textHtml ? (
          <div className={cn("mt-1", entry.voided && "opacity-60")}>
            <div
              ref={contentRef}
              className={cn("prose prose-sm max-w-[75ch] text-caption-l leading-relaxed text-black-500 [&_p]:my-0.5", !expanded && "line-clamp-4")}
              dangerouslySetInnerHTML={{ __html: textHtml }}
            />
            {isClamped || expanded ? (
              <button type="button" className="mt-1 text-xs font-semibold text-black-500 underline-offset-2 hover:underline" onClick={() => setExpanded((v) => !v)}>
                {expanded ? "Show less" : "Read more"}
              </button>
            ) : null}
          </div>
        ) : null}

        {mediaItems.length > 0 ? <MediaGallery items={mediaItems} aspectRatio="4/3" itemClassName="rounded-none" className="mt-3" /> : null}

        <EntryRecords
          projectId={projectId}
          visitors={entry.visitors ?? []}
          escalations={entry.escalations ?? []}
          userId={userId}
          canManage={canVoidEntry}
          voided={entry.voided}
        />

        {entry.voided && lastVoid ? (
          <p className="mt-2 max-w-[75ch] bg-[#FAFAFA] px-3 py-2 text-xs text-grey-450">
            <span className="font-semibold text-black-500">Voided by {lastVoid.voidedByName}.</span> {lastVoid.reason}
          </p>
        ) : null}
      </div>

      <VoidDailyLogEntryDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        authorName={entry.authorName}
        submitting={voidEntry.isPending}
        error={voidEntry.error ? (voidEntry.error as Error).message : null}
        onConfirm={(reason) =>
          voidEntry.mutate(
            { projectId, logDate, entryId: entry.id, reason },
            {
              onSuccess: () => {
                setVoidOpen(false);
                toast("Entry voided", "success");
              },
              onError: () => toast("Could not void entry"),
            },
          )
        }
      />
    </li>
  );
}

DiaryEntry.displayName = "DiaryEntry";
