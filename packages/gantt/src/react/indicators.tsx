import type { GanttIndicator } from "./types.ts";

/** 12px line icons, drawn rather than imported so the package needs no icon set. */
const PATHS: Record<GanttIndicator["icon"], string> = {
  // A pin: the date is held, not placed by the links.
  pin: "M4.5 1.5h3M5 1.5v3.2L3 7h6L7 4.7V1.5M6 7v3.5",
  // A play mark: work has begun on site.
  started: "M3.5 2v8l6-4z",
  // An hourglass: time was lost.
  delay: "M3 1.5h6M3 10.5h6M3.5 1.5c0 3 5 3 5 4.5s-5 1.5-5 4.5M8.5 1.5c0 3-5 3-5 4.5s5 1.5 5 4.5",
  // A down arrow onto a line: a date to finish by.
  deadline: "M6 1.5v6M3.5 5 6 7.5 8.5 5M2.5 10.5h7",
  // A warning triangle.
  warning: "M6 1.5 10.5 10h-9zM6 4.8v2.4M6 8.6v.1",
  // A tick.
  done: "M2.5 6.2 5 8.5l4.5-5",
};

/** The icons for one row, each with its sentence as the tooltip and the accessible name. */
export function Indicators({ items }: { items: readonly GanttIndicator[] }) {
  if (items.length === 0) return null;
  return (
    <span className="bpg-indicators" role="img" aria-label={items.map((i) => i.label).join(". ")}>
      {items.slice(0, 2).map((item) => (
        <svg key={item.icon} viewBox="0 0 12 12" width="12" height="12" className={`bpg-indicator bpg-indicator--${item.tone ?? "default"}`} aria-hidden="true">
          <title>{item.label}</title>
          <path d={PATHS[item.icon]} fill={item.icon === "started" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}
