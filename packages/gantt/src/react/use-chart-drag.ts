import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { dayNumber, isoFromDayNumber } from "../engine/calendar.ts";
import type { LinkType } from "../engine/types.ts";
import { ROW_HEIGHT } from "./bars.tsx";
import type { BarBox } from "./link-paths.ts";
import type { TimeScale } from "./scale.ts";
import type { GanttLinkRequest, GanttRow } from "./types.ts";

export type DragState =
  | { kind: "move"; id: string; days: number }
  | { kind: "resize"; id: string; days: number }
  | { kind: "link"; id: string; fromEnd: boolean; x: number; y: number }
  | null;

interface DragOptions {
  rows: readonly GanttRow[];
  boxes: ReadonlyMap<string, BarBox>;
  scale: TimeScale;
  enabled: boolean;
  onMove?(id: string, start: string): void;
  onResize?(id: string, finish: string): void;
  onLink?(link: GanttLinkRequest): void;
  onSelect?(id: string): void;
}

const shift = (iso: string, days: number) => isoFromDayNumber(dayNumber(iso) + days);

/**
 * Pointer handling for the plot: drag a bar to move it, drag its end to change
 * its length, drag from a round handle onto another bar to link them. Moves
 * snap to whole days. A press that does not move is a click and selects the row.
 */
export function useChartDrag({ rows, boxes, scale, enabled, onMove, onResize, onLink, onSelect }: DragOptions) {
  const [drag, setDrag] = useState<DragState>(null);
  const origin = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const point = (e: ReactPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  /** The bar under a point, and whether the point is nearer its start or its end. */
  function barAt(x: number, y: number): { id: string; atStart: boolean } | null {
    const index = Math.floor(y / ROW_HEIGHT);
    for (const [id, box] of boxes) {
      if (Math.floor((box.y - box.half) / ROW_HEIGHT) !== index) continue;
      if (x < box.x1 - 10 || x > box.x2 + 10) continue;
      return { id, atStart: x < (box.x1 + box.x2) / 2 };
    }
    return null;
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    const target = e.target as Element;
    const id = target.getAttribute("data-bar-id");
    const part = target.getAttribute("data-part");
    if (!id || e.button !== 0) return;
    onSelect?.(id);
    const row = byId.get(id);
    if (!enabled || !row || row.locked || !part) return;
    const p = point(e);
    origin.current = { ...p, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (part === "link-start" || part === "link-end") setDrag({ kind: "link", id, fromEnd: part === "link-end", ...p });
    else if (part === "resize" && row.kind === "task") setDrag({ kind: "resize", id, days: 0 });
    else if (part === "body" && row.kind !== "summary" && !row.fixedStart) setDrag({ kind: "move", id, days: 0 });
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (!drag || !origin.current) return;
    const p = point(e);
    const dx = p.x - origin.current.x;
    if (Math.abs(dx) > 3 || Math.abs(p.y - origin.current.y) > 3) origin.current.moved = true;
    if (drag.kind === "link") setDrag({ ...drag, x: p.x, y: p.y });
    else setDrag({ ...drag, days: Math.round(dx / scale.dayWidth) });
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    const current = drag;
    setDrag(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!current || !origin.current?.moved) return;
    const row = byId.get(current.id);
    if (!row) return;
    if (current.kind === "move" && current.days !== 0) onMove?.(row.id, shift(row.start, current.days));
    if (current.kind === "resize" && current.days !== 0) {
      const finish = shift(row.finish, current.days);
      onResize?.(row.id, finish < row.start ? row.start : finish);
    }
    if (current.kind === "link") {
      const p = point(e);
      const hit = barAt(p.x, p.y);
      if (!hit || hit.id === row.id || byId.get(hit.id)?.locked) return;
      const type = `${current.fromEnd ? "F" : "S"}${hit.atStart ? "S" : "F"}` as LinkType;
      onLink?.({ predecessorId: row.id, successorId: hit.id, type });
    }
  }

  function onPointerCancel() {
    setDrag(null);
    origin.current = null;
  }

  return { drag, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
