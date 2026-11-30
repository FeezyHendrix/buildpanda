import { Link } from "react-router-dom";
import type { TakeoffFolder } from "@/api/takeoffs";
import { cn } from "@/lib/utils";

interface Props {
  folder: TakeoffFolder;
  activeSessionId: string;
}

/**
 * The other drawings in this take-off, beside the sheet. A measured drawing
 * opens its current take-off; one not measured yet opens the folder, where
 * measuring starts.
 */
export function TakeoffRail({ folder, activeSessionId }: Props) {
  const drawings = folder.drawings.filter((d) => d.revisionStatus === "current");
  // one drawing has nothing to switch to
  if (drawings.length < 2) return null;
  const live = folder.sessions.filter((s) => s.supersededBy === null);

  return (
    <nav aria-label="Drawings in this take-off" className="hidden w-48 shrink-0 flex-col gap-1 overflow-y-auto rounded-none bg-surface-alt p-2 xl:flex">
      <p className="px-2 pb-1 pt-1 text-caption-m font-semibold text-ink-muted">Drawings</p>
      {drawings.map((drawing) => {
        const sessions = live.filter((s) => s.planId === drawing.id);
        const active = sessions.some((s) => s.id === activeSessionId);
        // the session being viewed if it is on this drawing, else the newest one
        const target = sessions.find((s) => s.id === activeSessionId) ?? [...sessions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const measured = sessions.reduce((sum, s) => sum + (s.lines?.total ?? 0), 0);
        return (
          <Link
            key={drawing.id}
            to={target ? `/measure/takeoff/${target.id}` : `/measure/${folder.takeoff.id}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-none px-2 py-2 outline-none focus-visible:shadow-focus",
              active ? "bg-white shadow-card" : "hover:bg-white/70",
            )}
          >
            <span className="block truncate text-caption-m font-semibold text-ink">{drawing.label ?? drawing.fileName}</span>
            <span className="block truncate text-caption-m text-ink-muted">
              {[drawing.revision ? `Rev ${drawing.revision}` : null, target ? `${measured} measured` : "Not measured"].filter(Boolean).join(" · ")}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
TakeoffRail.displayName = "TakeoffRail";
