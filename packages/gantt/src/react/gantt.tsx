import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { dayNumber, isoFromDayNumber, workingTime } from "../engine/calendar.ts";
import { GanttBar, ROW_HEIGHT, barBox } from "./bars.tsx";
import { DEFAULT_COLUMNS } from "./columns.tsx";
import { GanttGrid } from "./grid.tsx";
import { LinksLayer, type LinkKey } from "./links-layer.tsx";
import { timeScale } from "./scale.ts";
import { TimelineHeader } from "./timeline-header.tsx";
import { outline, visibleLines } from "./tree.ts";
import type { GanttHandle, GanttPreview, GanttProps, GanttRow } from "./types.ts";
import { useChartDrag } from "./use-chart-drag.ts";

const shift = (iso: string, days: number) => isoFromDayNumber(dayNumber(iso) + days);

/**
 * A Gantt chart in the manner of Microsoft Project: the task table on the
 * left, the timeline on the right, both scrolling together. It draws what it
 * is given and reports what the person did (move, resize, link, unlink, edit);
 * the caller reschedules and passes the new rows back.
 */
export const Gantt = forwardRef<GanttHandle, GanttProps>(function Gantt({
  rows, calendar, zoom = "week", today, columns = DEFAULT_COLUMNS, showFloat = false, showBaseline = true,
  links: linkMode = "all", visibleIds, readOnly = false, height = 560, selectedId: selectedProp, onSelect, onMove, onResize,
  onLink, onUnlink, onEditCell, onOpen, preview, label = "Gantt chart",
}, ref) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [ownSelected, setOwnSelected] = useState<string | null>(null);
  const [link, setLink] = useState<{ key: LinkKey; at: { x: number; y: number } } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const selectedId = selectedProp === undefined ? ownSelected : selectedProp;
  const select = (id: string | null) => {
    setOwnSelected(id);
    onSelect?.(id);
  };

  const lines = useMemo(() => outline(rows), [rows]);
  const numbers = useMemo(() => new Map(lines.map((l) => [l.row.id, l.number])), [lines]);
  const visible = useMemo(
    () => visibleLines(visibleIds ? lines.filter((l) => visibleIds.has(l.row.id)) : lines, collapsed),
    [lines, collapsed, visibleIds],
  );
  const time = useMemo(() => workingTime(calendar), [calendar]);
  // On a narrow screen the table keeps only the row number and name, so the timeline still has room.
  const [frameWidth, setFrameWidth] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const fullWidth = columns.reduce((sum, c) => sum + c.width, 0);
  const compact = frameWidth > 0 && frameWidth < fullWidth + 280;
  const shownColumns = compact
    ? columns.filter((c) => c.key === "number" || c.key === "name").map((c) => (c.key === "name" ? { ...c, width: Math.min(c.width, Math.max(120, frameWidth * 0.42)) } : c))
    : columns;
  const gridWidth = shownColumns.reduce((sum, c) => sum + c.width, 0);
  const editable = !readOnly;
  // Fit sizes days to the room left beside the table, less a scrollbar's width.
  const fitWidth = zoom === "fit" ? Math.max(0, frameWidth - gridWidth - 16) : 0;
  const scale = useMemo(() => timeScale(rows, zoom, today, fitWidth), [rows, zoom, today, fitWidth]);

  const shown = visible.map((l) => l.row);
  const baseBoxes = new Map(shown.map((row, i) => [row.id, barBox(row, i, scale)]));
  const { drag, handlers } = useChartDrag({
    rows: shown, boxes: baseBoxes, scale, enabled: editable,
    onMove, onResize, onLink, onSelect: (id) => select(id),
  });

  // While a bar is dragged it is drawn where it would land, and its links follow.
  const dragged = (row: GanttRow): GanttRow => {
    if (drag?.id !== row.id) return row;
    if (drag.kind === "move") return { ...row, start: shift(row.start, drag.days), finish: shift(row.finish, drag.days) };
    if (drag.kind === "resize") {
      const finish = shift(row.finish, drag.days);
      return { ...row, finish: finish < row.start ? row.start : finish };
    }
    return row;
  };
  const drawn = shown.map(dragged);
  const boxes = new Map(drawn.map((row, i) => [row.id, barBox(row, i, scale)]));
  const plotHeight = Math.max(drawn.length * ROW_HEIGHT, ROW_HEIGHT * 4);

  // What the drag would do to the rest of the programme, worked out once per day of movement.
  const changeKey = drag && drag.kind !== "link" && drag.days !== 0 ? `${drag.kind}:${drag.id}:${drag.days}` : null;
  const ripple = useMemo<GanttPreview | null>(() => {
    if (!changeKey || !drag || drag.kind === "link" || !preview) return null;
    const row = shown.find((r) => r.id === drag.id);
    if (!row) return null;
    return preview(drag.kind === "move" ? { id: row.id, start: shift(row.start, drag.days) } : { id: row.id, finish: dragged(row).finish });
    // The key holds everything the preview depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changeKey]);

  /** Scrolls the plot so this date sits a third of the way across the visible timeline. */
  function scrollToDate(date: string) {
    const el = scroller.current;
    if (!el) return;
    const room = Math.max(0, el.clientWidth - gridWidth);
    el.scrollTo({ left: Math.max(0, scale.x(date) - room / 3) });
  }
  /** Under the dragged bar, kept inside the part of the timeline that is showing. */
  function noteAt(box: { x1: number; y: number } | undefined) {
    const el = scroller.current;
    if (!box || !el) return { left: 0, top: 0 };
    const from = el.scrollLeft + 8;
    const to = el.scrollLeft + el.clientWidth - gridWidth - 260;
    return { left: Math.max(from, Math.min(box.x1, to)), top: box.y + 22 };
  }

  /** Brings a row's bar into the visible timeline when it is off to either side. */
  function revealBar(id: string) {
    const el = scroller.current;
    const box = baseBoxes.get(id);
    if (!el || !box) return;
    const from = el.scrollLeft;
    const to = from + el.clientWidth - gridWidth;
    if (box.x2 < from + 8 || box.x1 > to - 8) el.scrollTo({ left: Math.max(0, box.x1 - (el.clientWidth - gridWidth) / 3) });
  }
  useImperativeHandle(ref, () => ({
    scrollToDate,
    scrollToRow(id: string) {
      const index = shown.findIndex((r) => r.id === id);
      const el = scroller.current;
      if (index < 0 || !el) return;
      el.scrollTo({ top: Math.max(0, index * ROW_HEIGHT - el.clientHeight / 3), left: Math.max(0, scale.x(shown[index]!.start) - (el.clientWidth - gridWidth) / 3) });
    },
  }));

  // Open on today when the work spans it, otherwise on the start of the work.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (zoom === "fit") return void el.scrollTo({ left: 0 });
    const first = rows.reduce<string | null>((min, r) => (!min || r.start < min ? r.start : min), null);
    const last = rows.reduce<string | null>((max, r) => (!max || r.finish > max ? r.finish : max), null);
    if (today && first && last && today >= first && today <= last) {
      scrollToDate(today);
      // And down to the first task still running or to come, so the view opens on current work.
      const index = shown.findIndex((r) => r.kind !== "summary" && r.kind !== "group" && r.finish >= today);
      if (index > 2) el.scrollTop = (index - 2) * ROW_HEIGHT;
    }
    else if (first) el.scrollLeft = Math.max(0, scale.x(first) - 3 * scale.dayWidth);
    // Only when the axis itself changes, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale.first, scale.dayWidth, zoom]);

  const offDays = useMemo(() => {
    if (scale.dayWidth < 8) return [];
    const out: number[] = [];
    for (let d = 0; d < scale.days; d++) if (!time.isWorkingDay(isoFromDayNumber(scale.first + d))) out.push(d);
    return out;
  }, [scale, time, zoom]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!link) return;
    if (e.key === "Escape") setLink(null);
    if ((e.key === "Delete" || e.key === "Backspace") && editable && onUnlink) {
      e.preventDefault();
      onUnlink(link.key);
      setLink(null);
    }
  }

  const selectedIndex = drawn.findIndex((r) => r.id === selectedId);
  const linkFrom = drag?.kind === "link" ? boxes.get(drag.id) : undefined;

  return (
    <div className="bpg" role="group" aria-label={label} style={{ height }} onKeyDown={onKeyDown}>
      <div className="bpg-scroll" ref={scroller}>
        <div className="bpg-canvas" style={{ gridTemplateColumns: `${gridWidth}px ${scale.width}px` }}>
          <div className="bpg-corner" role="row">
            {shownColumns.map((c) => (
              <div key={c.key} role="columnheader" className={`bpg-head bpg-cell--${c.align ?? "left"}`} style={{ width: c.width }}>
                {c.header}
              </div>
            ))}
          </div>
          <TimelineHeader scale={scale} today={today} scroller={scroller} />
          <div className="bpg-grid" role="treegrid" aria-label={`${label} tasks`} style={{ width: gridWidth }}>
            <GanttGrid
              lines={visible}
              columns={shownColumns}
              rowNumber={(id) => numbers.get(id)}
              collapsed={collapsed}
              selectedId={selectedId}
              editable={editable}
              onSelect={(id) => {
                select(id);
                revealBar(id);
              }}
              onEditCell={onEditCell}
              onToggle={(id) =>
                setCollapsed((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
            />
          </div>
          <div className="bpg-plot" style={{ height: plotHeight }} onClick={() => setLink(null)}>
            <svg
              width={scale.width}
              height={plotHeight}
              className={drag ? `bpg-svg bpg-svg--${drag.kind}` : "bpg-svg"}
              onDoubleClick={(e) => {
                // The press may have captured the pointer to the chart, so look at what is under it.
                const under = document.elementFromPoint(e.clientX, e.clientY);
                const id = under?.closest("[data-bar-id]")?.getAttribute("data-bar-id");
                if (id) onOpen?.(id);
              }}
              {...handlers}
            >
              {offDays.map((d) => (
                <rect key={d} className="bpg-offday" x={d * scale.dayWidth} y={0} width={scale.dayWidth} height={plotHeight} />
              ))}
              {scale.bottom.map((t) => (
                <line key={t.x} className="bpg-gridline" x1={t.x} x2={t.x} y1={0} y2={plotHeight} />
              ))}
              {selectedIndex >= 0 ? (
                <rect className="bpg-row-selected" x={0} y={selectedIndex * ROW_HEIGHT} width={scale.width} height={ROW_HEIGHT} />
              ) : null}
              {today ? (
                <line className="bpg-today" x1={scale.x(today) + scale.dayWidth / 2} x2={scale.x(today) + scale.dayWidth / 2} y1={0} y2={plotHeight} />
              ) : null}
              <LinksLayer
                rows={drawn}
                boxes={boxes}
                only={linkMode === "selected" ? selectedId ?? null : undefined}
                selected={link?.key ?? null}
                selectable={editable && Boolean(onUnlink)}
                onSelect={(key, at) => setLink(key && at ? { key, at } : null)}
              />
              {drawn.map((row, i) => (
                <GanttBar
                  key={row.id}
                  row={row}
                  index={i}
                  scale={scale}
                  box={boxes.get(row.id)!}
                  selected={row.id === selectedId}
                  showFloat={showFloat}
                  showBaseline={showBaseline}
                  editable={editable}
                />
              ))}
              {ripple ? <Ghosts rows={drawn} moved={ripple.rows} skip={drag?.id ?? ""} scale={scale} /> : null}
              {linkFrom && drag?.kind === "link" ? (
                <line className="bpg-link-draft" x1={drag.fromEnd ? linkFrom.x2 : linkFrom.x1} y1={linkFrom.y} x2={drag.x} y2={drag.y} />
              ) : null}
            </svg>
            {ripple?.note && drag ? (
              <div className={`bpg-drag-note bpg-drag-note--${ripple.tone ?? "default"}`} role="status" style={noteAt(boxes.get(drag.id))}>
                {ripple.note}
              </div>
            ) : null}
            {link && editable && onUnlink ? (
              <button
                type="button"
                className="bpg-unlink"
                style={{ left: link.at.x + 10, top: link.at.y - 14 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onUnlink(link.key);
                  setLink(null);
                }}
              >
                Remove link
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
});

/** Dashed outlines where the rows a drag would push or pull would land. */
function Ghosts({ rows, moved, skip, scale }: { rows: readonly GanttRow[]; moved: GanttPreview["rows"]; skip: string; scale: ReturnType<typeof timeScale> }) {
  return (
    <g aria-hidden="true">
      {rows.map((row, i) => {
        const to = moved.get(row.id);
        if (!to || row.id === skip || row.kind === "summary" || row.kind === "group" || (to.start === row.start && to.finish === row.finish)) return null;
        const box = barBox({ ...row, ...to }, i, scale);
        const cls = `bpg-ghost${row.critical ? " bpg-ghost--critical" : ""}`;
        if (row.kind === "milestone") {
          const cx = (box.x1 + box.x2) / 2;
          return <path key={row.id} className={cls} d={`M${cx},${box.y - 7} l7,7 l-7,7 l-7,-7 Z`} />;
        }
        return <rect key={row.id} className={cls} x={box.x1} y={box.y - box.half} width={box.x2 - box.x1} height={box.half * 2} rx={2} />;
      })}
    </g>
  );
}
