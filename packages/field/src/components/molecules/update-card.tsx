import { RichContent } from "@/components/rich-text/rich-content";
import { Badge, PendingBadge } from "@/components/atoms";
import Icon from "@/components/atoms/icon";
import { MediaGallery } from "./media-gallery";
import type { LocalProjectUpdate } from "@/db/updates-repository";
import { formatDateTime } from "@/lib/dates";
/** Shared feed post: author, narrative, full media and the discussion action. */
export function UpdateCard({ update, onPress, expanded = false }: {
    update: LocalProjectUpdate;
    onPress?: () => void;
    expanded?: boolean;
}) {
    const initials = update.author.name.trim().split(/\s+/).slice(0, 2).map((name) => name[0] ?? "").join("").toUpperCase();
    return (<article className="-mx-4 flex flex-col gap-3 border-y border-line bg-surface px-4 py-4">
      <header className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-50 text-sm font-semibold text-primary-700">{initials || "BP"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink">{update.author.name || "Project team"}</span>
          <span className="block text-sm text-ink-muted">{formatDateTime(update.createdAt)} · {update.category}</span>
        </span>
        {update.isPendingSync ? <PendingBadge /> : update.isDraft ? <Badge>Draft</Badge> : null}
      </header>
      {onPress ? <button type="button" onClick={onPress} aria-label={update.title} className="min-h-11 justify-start text-left font-heading-semibold text-lg leading-snug text-ink">{update.title}</button> : <h2 className="font-heading-semibold text-lg leading-snug text-ink">{update.title}</h2>}
      <RichContent html={update.descriptionHtml} text={update.description}/>
      <MediaGallery media={update.media}/>
      {!expanded && onPress ? <button type="button" onClick={onPress} aria-label={`Comments on ${update.title}`} className="-mx-4 -mb-4 min-h-12 gap-2 border-t border-hairline text-base font-semibold text-primary-500 active:bg-surface-alt"><Icon name="chatbubble-outline" size={19}/>Comments</button> : null}
    </article>);
}
