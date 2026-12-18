import { useEffect, useState, type RefObject } from "react";
import type { TimeScale } from "./scale.ts";

/** Roughly how wide a label is, so a label that will not fit is left out rather than cut. */
const labelWidth = (text: string) => text.length * 7 + 12;

/**
 * Two rows of time labels over the plot, such as months over weeks, with today
 * marked. A month that began before the visible edge keeps its label at that
 * edge for as long as the label fits in what is left of the month.
 */
export function TimelineHeader({ scale, today, scroller }: { scale: TimeScale; today?: string | null; scroller: RefObject<HTMLDivElement | null> }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setLeft(el.scrollLeft));
    };
    read();
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", read);
    };
  }, [scroller]);

  return (
    <div className="bpg-scale" style={{ width: scale.width }} aria-hidden="true">
      <div className="bpg-scale-row">
        {scale.top.map((t) => {
          const at = Math.max(t.x, left);
          const fits = t.x + t.width - at >= labelWidth(t.label);
          return (
            <div key={t.x} className="bpg-tick" style={{ left: t.x, width: t.width }}>
              {fits ? <span style={{ marginLeft: at - t.x }}>{t.label}</span> : null}
            </div>
          );
        })}
      </div>
      <div className="bpg-scale-row">
        {scale.bottom.map((t) => (
          <div key={t.x} className="bpg-tick bpg-tick--minor" style={{ left: t.x, width: t.width }}>
            {t.width >= 22 ? <span>{t.label}</span> : null}
          </div>
        ))}
      </div>
      {today ? <div className="bpg-today-flag" style={{ left: scale.x(today) + scale.dayWidth / 2 }}>Today</div> : null}
    </div>
  );
}
