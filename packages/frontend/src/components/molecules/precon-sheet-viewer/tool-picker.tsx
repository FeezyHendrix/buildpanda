import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/atoms/button";
import { PRECON_TOOL_GROUPS, PRECON_TOOL_META, type PreconToolMeta } from "@/lib/precon-meta";
import { TOOL_ICONS } from "./tool-icons";

interface Props {
  /** Whether a tool reads as on right now (active mode, or a toggle that is on). */
  activeFor: (meta: PreconToolMeta) => boolean;
  /** Why a tool cannot be used right now, or null. */
  blockedFor: (meta: PreconToolMeta) => string | null;
  /** What a pickable tool needs first, shown as its hint line. */
  needsFor: (meta: PreconToolMeta) => string | null;
  onActivate: (meta: PreconToolMeta) => void;
  /** Extra classes for the More button, which sits differently in the strip and the rail. */
  triggerClassName?: string;
  /** A blocked tool was chosen: show the reason instead of entering the mode. */
  onBlockedAttempt: (meta: PreconToolMeta, reason: string) => void;
}

function ToolRow({ meta, active, blocked, needs, onChoose }: { meta: PreconToolMeta; active: boolean; blocked: string | null; needs: string | null; onChoose: () => void }) {
  const Icon = TOOL_ICONS[meta.key];
  return (
    <Button
      type="button"
      size="md"
      variant="ghost"
      data-tool-key={meta.key}
      data-picker-item="true"
      aria-pressed={active}
      aria-disabled={blocked ? true : undefined}
      onClick={onChoose}
      className={cn(
        "h-auto min-h-10 w-full justify-start gap-2.5 px-2 py-1.5 text-left font-normal",
        active && "bg-primary-50 hover:bg-primary-50",
        blocked && "cursor-not-allowed",
      )}
    >
      <Icon className={cn("size-4 shrink-0", blocked ? "opacity-40" : "text-ink-muted")} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-caption-l", active ? "font-semibold text-primary-700" : blocked ? "font-normal text-ink-muted" : "font-medium text-ink")}>
          {meta.label}
          {meta.unit ? <span className="font-normal text-ink-muted"> · {meta.unit}</span> : null}
        </span>
        <span className="block text-caption-m leading-tight text-ink-muted">{blocked ?? needs ?? meta.hint}</span>
      </span>
      <kbd className="shrink-0 rounded-none border border-line bg-surface-alt px-1 text-caption-s font-semibold text-ink-muted">{meta.shortcut}</kbd>
    </Button>
  );
}
ToolRow.displayName = "ToolRow";

/**
 * The More button and the panel it opens. The panel is not a modal: it grows
 * out of the button, beside the rail, and lists every tool by group with its
 * shortcut. Escape or a click anywhere else closes it, and focus goes back to
 * the button.
 *
 * Motion: one entrance for the whole panel, scaled from the button it came
 * from. The rows are already there; a tool list opened many times a day must
 * not trickle in.
 */
export function ToolPicker({ activeFor, blockedFor, needsFor, onActivate, onBlockedAttempt, triggerClassName }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            data-tool-picker-trigger="true"
            aria-label={`More tools (${PRECON_TOOL_META.length} in all)`}
            className={cn(
              "h-auto shrink-0 flex-col gap-0.5 border-t border-line px-1 py-1.5 font-medium text-ink-muted",
              open && "bg-grey-100 text-ink",
              triggerClassName,
            )}
          />
        }
      >
        <LayoutGrid className="size-4 shrink-0" aria-hidden="true" />
        <span className="w-full text-balance break-words text-center leading-tight">More</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="right" align="end" sideOffset={8} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label="All tools"
            data-tool-picker="true"
            className={cn(
              "flex max-h-[var(--available-height)] w-[min(38rem,calc(100vw-5rem))] flex-col border border-line bg-white shadow-drawer outline-none",
              "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
              "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
              "data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:duration-100",
              "motion-reduce:transition-none",
            )}
          >
            <div data-tool-picker-scroll="true" className="tool-rail-scroll min-h-0 flex-1 gap-x-2 overflow-y-auto px-1.5 py-1.5 sm:columns-2">
              {PRECON_TOOL_GROUPS.map((group) => (
                <div key={group} role="group" aria-label={group} className="break-inside-avoid pb-1">
                  <p className="px-2 pb-0.5 pt-1.5 text-caption-m font-semibold capitalize text-ink-muted">{group}</p>
                  {PRECON_TOOL_META.filter((meta) => meta.group === group).map((meta) => {
                    const blocked = blockedFor(meta);
                    return (
                      <ToolRow
                        key={meta.key}
                        meta={meta}
                        active={activeFor(meta)}
                        blocked={blocked}
                        needs={needsFor(meta)}
                        onChoose={() => {
                          if (blocked) return onBlockedAttempt(meta, blocked);
                          onActivate(meta);
                          setOpen(false);
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
ToolPicker.displayName = "ToolPicker";
