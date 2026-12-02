import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { preconPresenceKeys } from "@/hooks/query-keys";
import { useRealtime, type LiveCursorMap } from "@/lib/realtime";

const SEND_EVERY_MS = 100;
const MAX_DRAFT_POINTS = 64;
// other people's work is drawn in ink, so the one accent stays the person's own
const INK = "#131B2E";

interface Props {
  sessionId: string;
  sheetId: string;
  toPx: (pt: number[]) => [number, number];
  toPt: (pxX: number, pxY: number) => [number, number];
  cssZoom: number;
  /** The shape this person is part-way through drawing; the others watch it grow. */
  draft: number[][];
}

/**
 * Working together on one drawing: everyone else's pointer, with their name,
 * and the shape each is part-way through. Nothing here is stored; a saved
 * measurement reaches the others through the row events.
 */
export function LiveCursors({ sessionId, sheetId, toPx, toPt, cssZoom, draft }: Props) {
  const { send } = useRealtime();
  const rootRef = useRef<SVGSVGElement>(null);
  const { data: cursors = {} } = useQuery<LiveCursorMap>({
    queryKey: preconPresenceKeys.cursors(sessionId),
    queryFn: () => ({}),
    enabled: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  // the listener outlives renders, so it reads the current maths through a ref
  const latest = useRef({ toPt, cssZoom, draft });
  latest.current = { toPt, cssZoom, draft };

  useEffect(() => {
    const root = rootRef.current;
    const host = root?.closest<HTMLElement>("[data-sheet-canvas]");
    if (!root || !host || !sheetId) return;
    const channelId = `precon:${sessionId}`;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = (point: [number, number] | null) => {
      last = Date.now();
      const points = point ? latest.current.draft.slice(-MAX_DRAFT_POINTS).map((p) => [p[0]!, p[1]!]) : [];
      send({ action: "cursor", channelId, sheetId, point, draft: points });
    };
    const move = (e: MouseEvent) => {
      // the svg sits at the sheet's origin inside the zoomed layer
      const origin = root.getBoundingClientRect();
      const { toPt: map, cssZoom: zoom } = latest.current;
      const point = map((e.clientX - origin.left) / zoom, (e.clientY - origin.top) / zoom);
      clearTimeout(timer);
      const wait = SEND_EVERY_MS - (Date.now() - last);
      if (wait <= 0) flush(point);
      else timer = setTimeout(() => flush(point), wait);
    };
    const leave = () => {
      clearTimeout(timer);
      flush(null);
    };
    host.addEventListener("mousemove", move);
    host.addEventListener("mouseleave", leave);
    return () => {
      host.removeEventListener("mousemove", move);
      host.removeEventListener("mouseleave", leave);
      leave();
    };
  }, [sessionId, sheetId, send]);

  const k = 1 / cssZoom;
  const others = Object.entries(cursors).filter(([, c]) => c.sheetId === sheetId && c.point);

  return (
    <svg ref={rootRef} width={1} height={1} className="pointer-events-none absolute left-0 top-0 overflow-visible" aria-hidden="true">
      {others.map(([userId, cursor]) => {
        const [x, y] = toPx(cursor.point!);
        const trail = [...cursor.draft, cursor.point!].map((p) => toPx(p).join(",")).join(" ");
        const label = cursor.name.split(" ")[0] || "Someone";
        return (
          <g key={userId}>
            {cursor.draft.length > 0 ? (
              <polyline points={trail} fill="none" stroke={INK} strokeWidth={2 * k} strokeDasharray={`${6 * k} ${4 * k}`} strokeLinejoin="round" />
            ) : null}
            <g transform={`translate(${x} ${y}) scale(${k})`}>
              <path d="M0 0 L0 15 L4.2 11.2 L7 17.5 L9.4 16.4 L6.6 10.3 L12 10.3 Z" fill={INK} stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" />
              <rect x={12} y={16} rx={5} width={label.length * 6.6 + 14} height={19} fill={INK} />
              <text x={19} y={29.5} fill="#fff" fontSize={11} fontWeight={600}>
                {label}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
LiveCursors.displayName = "LiveCursors";
