import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

export interface WorkspaceTab {
  id: string;
  label: string;
  to: string;
  /** A small number beside the label: documents in the register, take-offs, items needing attention. */
  count?: number;
  /** The count is something waiting for a person, so it reads in the warning colour. */
  waiting?: boolean;
}

interface WorkspaceTabsProps {
  tabs: readonly WorkspaceTab[];
  activeId: string;
  ariaLabel: string;
  /** The open tab's main action, on the same rule as the tabs. */
  actions?: ReactNode;
}

/**
 * The estimate's sections as links, so each has an address. One marker slides
 * under the open section instead of blinking from tab to tab; it does not
 * animate on first paint, on resize, or for people who ask for less motion.
 */
export function WorkspaceTabs({ tabs, activeId, ariaLabel, actions }: WorkspaceTabsProps) {
  const listRef = useRef<HTMLElement>(null);
  const [marker, setMarker] = useState<{ left: number; width: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const widthKey = tabs.map((tab) => `${tab.id}:${tab.count ?? ""}`).join("|");

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const place = () => {
      const active = list.querySelector<HTMLElement>('[aria-current="page"]');
      setMarker(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    place();
    // fonts loading and the window resizing both move the tabs; follow without animating
    const observer = new ResizeObserver(() => {
      setMoving(false);
      place();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeId, widthKey]);

  // the marker starts in place; only a later change of tab slides it
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMoving(true));
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  return (
    <div className="flex min-h-11 items-stretch justify-between gap-4 border-b border-line px-6">
      <nav ref={listRef} aria-label={ariaLabel} className="relative flex items-stretch gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => (
          <NavLink
            key={tab.id}
            to={tab.to}
            end
            aria-current={tab.id === activeId ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-caption-l font-medium outline-none",
              "transition-colors duration-150 focus-visible:bg-grey-50 focus-visible:text-ink",
              tab.id === activeId ? "text-primary-600" : "text-ink-muted hover:text-ink",
            )}
          >
            {tab.label}
            {tab.count ? (
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 py-0.5 text-center text-caption-s font-semibold tabular-nums leading-none",
                  tab.waiting ? "bg-[#FFFBEB] text-[#BB4D00]" : "bg-grey-100 text-ink-subtle",
                )}
              >
                {tab.count}
                {tab.waiting ? <span className="sr-only"> waiting</span> : null}
              </span>
            ) : null}
          </NavLink>
        ))}
        {marker ? (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-primary-500 motion-reduce:transition-none",
              moving && "transition-transform duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)]",
            )}
            style={{ transform: `translateX(${marker.left}px) scaleX(${marker.width})` }}
          />
        ) : null}
      </nav>
      {actions ? <div className="flex shrink-0 items-center gap-2 py-1">{actions}</div> : null}
    </div>
  );
}
WorkspaceTabs.displayName = "WorkspaceTabs";
