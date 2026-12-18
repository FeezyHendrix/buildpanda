import type { TimeScale } from "./scale.ts";
import { days, shortDate } from "./format.ts";
import type { BarBox } from "./link-paths.ts";
import type { GanttMarker, GanttRow } from "./types.ts";

export const ROW_HEIGHT = 32;
const BAR_TOP = 7;
const BAR_HEIGHT = 14;
const DIAMOND = 7;

/** Where a row's bar sits, for drawing it, its links and finding it under the pointer. */
export function barBox(row: GanttRow, index: number, scale: TimeScale): BarBox {
  const top = index * ROW_HEIGHT;
  if (row.kind === "milestone") {
    const cx = scale.x(row.start) + scale.dayWidth / 2;
    return { x1: cx - DIAMOND, x2: cx + DIAMOND, y: top + BAR_TOP + BAR_HEIGHT / 2, half: DIAMOND };
  }
  const x1 = scale.x(row.start);
  const x2 = scale.x(row.finish) + scale.dayWidth;
  if (row.kind === "summary") return { x1, x2, y: top + 13, half: 3 };
  return { x1, x2: Math.max(x2, x1 + 2), y: top + BAR_TOP + BAR_HEIGHT / 2, half: BAR_HEIGHT / 2 };
}

function tip(row: GanttRow): string {
  const span = row.kind === "milestone" ? shortDate(row.start) : `${shortDate(row.start)} to ${shortDate(row.finish)}, ${days(row.duration)}`;
  const float = row.critical || row.totalFloat === null || row.totalFloat === undefined || row.kind === "summary"
    ? ""
    : `\nCan slip ${days(row.totalFloat)} before the finish moves`;
  const progress = row.progress ? `\n${Math.round(row.progress)}% complete` : "";
  const marks = (row.markers ?? []).map((m) => `\n${m.label}`).join("");
  return `${row.name}\n${span}${progress}${float}${row.critical ? "\nOn the critical path: a slip here moves the finish" : ""}${marks}`;
}

/** A deadline arrow or a hatched period on the row, drawn behind the bar. */
function Marker({ marker, top, scale }: { marker: GanttMarker; top: number; scale: TimeScale }) {
  if (marker.kind === "period") {
    const x = scale.x(marker.start);
    const w = Math.max(scale.dayWidth, scale.x(marker.finish) + scale.dayWidth - x);
    return <rect className="bpg-period" x={x} y={top + BAR_TOP - 3} width={w} height={BAR_HEIGHT + 6} rx={2}><title>{marker.label}</title></rect>;
  }
  const x = scale.x(marker.date) + scale.dayWidth;
  return (
    <g className={`bpg-deadline${marker.missed ? " bpg-deadline--missed" : ""}`}>
      <title>{marker.label}</title>
      <line x1={x} x2={x} y1={top + 8} y2={top + ROW_HEIGHT - 4} />
      <path d={`M${x - 4.5},${top + 2} H${x + 4.5} L${x},${top + 8.5} Z`} />
    </g>
  );
}

interface BarProps {
  row: GanttRow;
  index: number;
  scale: TimeScale;
  box: BarBox;
  selected: boolean;
  showFloat: boolean;
  showBaseline: boolean;
  editable: boolean;
}

/**
 * One row's drawing: the bar (or summary bracket, or milestone diamond), its
 * progress, its baseline under it and its float after it. The parts carry
 * data attributes the drag handler reads, so the bar holds no pointer logic.
 */
export function GanttBar({ row, index, scale, box, selected, showFloat, showBaseline, editable }: BarProps) {
  if (row.kind === "group") return null;
  const top = index * ROW_HEIGHT;
  const tone = row.tone === "muted" ? "muted" : row.critical ? "critical" : "normal";
  const handles = editable && !row.locked;
  const cls = `bpg-bar bpg-bar--${row.kind} bpg-bar--${tone}${selected ? " bpg-bar--selected" : ""}${handles ? "" : " bpg-bar--locked"}${row.fixedStart ? " bpg-bar--fixed-start" : ""}`;

  const baseline = showBaseline && row.baselineStart && row.baselineFinish && row.kind !== "summary"
    ? { x: scale.x(row.baselineStart), w: Math.max(2, scale.x(row.baselineFinish) + scale.dayWidth - scale.x(row.baselineStart)) }
    : null;
  const floatEnd = showFloat && row.lateFinish && (row.totalFloat ?? 0) > 0 ? scale.x(row.lateFinish) + scale.dayWidth : null;

  return (
    <g className={cls} data-bar-id={row.id} role="img" aria-label={tip(row).replace(/\n/g, ". ")}>
      <title>{tip(row)}</title>
      {baseline ? <rect className="bpg-baseline" x={baseline.x} y={top + BAR_TOP + BAR_HEIGHT + 3} width={baseline.w} height={4} /> : null}
      {(row.markers ?? []).map((m, i) => <Marker key={i} marker={m} top={top} scale={scale} />)}
      {floatEnd && floatEnd > box.x2 ? (
        <path className="bpg-float" d={`M${box.x2},${top + BAR_TOP + BAR_HEIGHT - 1} H${floatEnd} M${floatEnd},${top + BAR_TOP + BAR_HEIGHT - 4} V${top + BAR_TOP + BAR_HEIGHT + 2}`} />
      ) : null}
      {row.kind === "milestone" ? (
        <path
          className="bpg-milestone"
          data-bar-id={row.id}
          data-part="body"
          d={`M${(box.x1 + box.x2) / 2},${box.y - DIAMOND} l${DIAMOND},${DIAMOND} l${-DIAMOND},${DIAMOND} l${-DIAMOND},${-DIAMOND} Z`}
        />
      ) : row.kind === "summary" ? (
        <path
          className="bpg-summary"
          data-bar-id={row.id}
          d={`M${box.x1},${top + 10} H${box.x2} V${top + 20} L${box.x2 - 5},${top + 16} H${box.x1 + 5} L${box.x1},${top + 20} Z`}
        />
      ) : (
        <>
          <rect className="bpg-task" data-bar-id={row.id} data-part="body" x={box.x1} y={top + BAR_TOP} width={box.x2 - box.x1} height={BAR_HEIGHT} rx={2} />
          {row.progress ? (
            <rect
              className="bpg-progress"
              x={box.x1}
              y={top + BAR_TOP + BAR_HEIGHT / 2 - 2}
              width={((box.x2 - box.x1) * Math.min(100, row.progress)) / 100}
              height={4}
              pointerEvents="none"
            />
          ) : null}
          {handles ? <rect className="bpg-resize" data-bar-id={row.id} data-part="resize" x={box.x2 - 5} y={top + BAR_TOP} width={6} height={BAR_HEIGHT} /> : null}
        </>
      )}
      {row.kind === "milestone" ? (
        <text className="bpg-milestone-label" x={box.x2 + 4} y={box.y + 4}>{shortDate(row.start)}</text>
      ) : null}
      {handles ? (
        <>
          <circle className="bpg-handle" data-bar-id={row.id} data-part="link-start" cx={box.x1 - 7} cy={box.y} r={4} />
          <circle className="bpg-handle" data-bar-id={row.id} data-part="link-end" cx={box.x2 + 7} cy={box.y} r={4} />
        </>
      ) : null}
    </g>
  );
}
