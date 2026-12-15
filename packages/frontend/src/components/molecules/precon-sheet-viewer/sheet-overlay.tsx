import type { PreconBoqRow, PreconGeometry } from "@/api/precon";
import { getElementStyle } from "./element-styles";

interface Props {
  widthPx: number;
  heightPx: number;
  geometries: PreconGeometry[];
  rowById: Map<string, PreconBoqRow>;
  selectedRowId: string | null;
  onSelectRow: (rowId: string | null) => void;
  /** Multi-selected shapes (batch); ringed and offered to the batch bar. */
  batchIds?: ReadonlySet<string>;
  onPickGeometry?: (geometry: PreconGeometry, e: React.MouseEvent) => void;
  /** Press on a SELECTED shape: whole-selection drag (batch move on release). */
  onGeometryPointerDown?: (geometry: PreconGeometry, e: React.PointerEvent) => void;
  /** Canvas-px ghost offset of the selection while it is being dragged. */
  dragDeltaPx?: [number, number] | null;
  draft: number[][];
  draftColor?: string;
  /** An area in progress or awaiting its name: drawn closed and filled. */
  draftClosed?: boolean;
  /** The points to dot: the clicks, not every densified arc vertex. Defaults to the draft. */
  draftMarkers?: number[][];
  /** An Alt-clicked arc middle waiting for its end point. */
  arcMid?: number[] | null;
  /** The first anchor of a closable polygon: clicking it closes the shape. */
  closeHint?: number[] | null;
  toPx: (pt: number[]) => [number, number];
  /** When set, only these rows draw at full strength; the rest are dimmed. */
  emphasisRowIds?: ReadonlySet<string> | null;
  /**
   * The sheet's zoom. The overlay is drawn inside the zoomed sheet, so without
   * this a 2.5px line on a sheet fitted at 25% is a hairline nobody can see.
   */
  cssZoom?: number;
}

function StatusBadge({ at, status, k }: { at: [number, number]; status: PreconBoqRow["status"]; k: number }) {
  if (status !== "verified" && status !== "needs_review") return null;
  const [bx, by] = at;
  return <circle cx={bx} cy={by} r={4 * k} fill={status === "verified" ? "#059669" : "#d97706"} stroke="#fff" strokeWidth={1.5 * k} />;
}
StatusBadge.displayName = "StatusBadge";

function GeometryShape({
  geometry,
  row,
  selected,
  dimmed,
  onPick,
  toPx,
  k,
}: {
  geometry: PreconGeometry;
  row: PreconBoqRow;
  selected: boolean;
  dimmed: boolean;
  onPick: (e: React.MouseEvent) => void;
  toPx: Props["toPx"];
  /** Screen pixels to sheet pixels: line weights and markers keep their size at every zoom. */
  k: number;
}) {
  const stroke = getElementStyle(row.elementGroup).color;
  const pts = geometry.vertices.map(toPx);
  const badge = pts.length > 0 ? <StatusBadge at={pts[0]!} status={row.status} k={k} /> : null;
  // dimmed shapes stay legible enough to click, but never compete
  const opacity = dimmed ? 0.22 : 1;
  // A selected line is the one being read: its own colour, laid on solidly
  // enough to see the shape at a glance while the drawing still shows through.
  const SELECTED_FILL = 0.42;

  if (geometry.kind === "count") {
    return (
      <g onClick={onPick} className="cursor-pointer" opacity={opacity}>
        {pts.map(([x, y], i) => (
          <circle
            key={`${geometry.id}-${i}`}
            cx={x}
            cy={y}
            r={(selected ? 8 : 6) * k}
            fill={stroke}
            fillOpacity={0.35}
            stroke={selected ? "#004DE7" : stroke}
            strokeWidth={(selected ? 3 : 2) * k}
          />
        ))}
        {badge}
      </g>
    );
  }
  const path = pts.map(([x, y]) => `${x},${y}`).join(" ");
  if (geometry.kind === "linear") {
    return (
      <g onClick={onPick} className="cursor-pointer" opacity={opacity}>
        {selected ? <polyline points={path} fill="none" stroke="#004DE7" strokeWidth={9 * k} strokeOpacity={0.3} strokeLinecap="round" strokeLinejoin="round" /> : null}
        <polyline points={path} fill="none" stroke={stroke} strokeWidth={(selected ? 4 : 3) * k} strokeLinecap="round" strokeLinejoin="round" />
        {badge}
      </g>
    );
  }
  return (
    <g onClick={onPick} className="cursor-pointer" opacity={opacity}>
      {selected ? <polygon points={path} fill="none" stroke="#fff" strokeWidth={7 * k} strokeOpacity={0.9} /> : null}
      <polygon
        points={path}
        fill={stroke}
        fillOpacity={geometry.kind === "deduction" ? 0.08 : selected ? SELECTED_FILL : 0.15}
        stroke={stroke}
        strokeWidth={(selected ? 4 : 2.5) * k}
        strokeDasharray={geometry.kind === "deduction" ? `${6 * k} ${4 * k}` : undefined}
      />
      {badge}
    </g>
  );
}
GeometryShape.displayName = "GeometryShape";

/** The measurement overlay drawn over the rasterised sheet, in canvas pixels. */
export function SheetOverlay({ widthPx, heightPx, geometries, rowById, selectedRowId, onSelectRow, batchIds, onPickGeometry, onGeometryPointerDown, dragDeltaPx = null, cssZoom = 1, draft, draftColor = "#004DE7", draftClosed = false, draftMarkers, arcMid = null, closeHint = null, toPx, emphasisRowIds = null }: Props) {
  const markers = draftMarkers ?? draft;
  const k = 1 / Math.max(cssZoom, 0.05);
  const mid = arcMid ? toPx(arcMid) : null;
  return (
    <svg className="absolute left-0 top-0" width={widthPx} height={heightPx} viewBox={`0 0 ${widthPx} ${heightPx}`}>
      {geometries.map((g) => {
        const row = rowById.get(g.rowId);
        if (!row || row.status === "rejected") return null;
        const batchSelected = batchIds?.has(g.id) ?? false;
        // the whole selection ghosts along while it is dragged; the receipt lands on release
        const dragTransform = batchSelected && dragDeltaPx ? `translate(${dragDeltaPx[0]}, ${dragDeltaPx[1]})` : undefined;
        return (
          <g
            key={g.id}
            data-geometry-id={g.id}
            data-row-id={g.rowId}
            data-batch-selected={batchSelected || undefined}
            transform={dragTransform}
            onPointerDown={batchSelected && onGeometryPointerDown ? (e) => onGeometryPointerDown(g, e) : undefined}
          >
            {batchSelected && g.vertices.length > 0 ? (
              <polygon points={g.vertices.map((v) => toPx(v).join(",")).join(" ")} fill="none" stroke="#7C3AED" strokeWidth={5 * k} strokeOpacity={0.5} strokeDasharray={`${8 * k} ${5 * k}`} />
            ) : null}
            <GeometryShape
              geometry={g}
              row={row}
              selected={g.rowId === selectedRowId}
              dimmed={emphasisRowIds !== null && !emphasisRowIds.has(g.rowId)}
              toPx={toPx}
              k={k}
              onPick={(e) => {
                e.stopPropagation();
                if (onPickGeometry) return onPickGeometry(g, e);
                onSelectRow(g.rowId);
              }}
            />
          </g>
        );
      })}
      {draft.length > 0 && draftClosed && draft.length >= 3 ? (
        <polygon points={draft.map((v) => toPx(v).join(",")).join(" ")} fill={draftColor} fillOpacity={0.12} stroke={draftColor} strokeWidth={2.5 * k} strokeDasharray={`${5 * k} ${4 * k}`} />
      ) : draft.length > 0 ? (
        <polyline points={draft.map((v) => toPx(v).join(",")).join(" ")} fill="none" stroke={draftColor} strokeWidth={2.5 * k} strokeDasharray={`${5 * k} ${4 * k}`} />
      ) : null}
      {markers.map((v, i) => {
        const [x, y] = toPx(v);
        return <circle key={i} cx={x} cy={y} r={4.5 * k} fill={draftColor} />;
      })}
      {mid ? <circle cx={mid[0]} cy={mid[1]} r={4.5 * k} fill="none" stroke={draftColor} strokeWidth={1.5 * k} strokeDasharray={`${2 * k} ${2 * k}`} /> : null}
      {closeHint ? <circle data-close-hint cx={toPx(closeHint)[0]} cy={toPx(closeHint)[1]} r={10 * k} fill="none" stroke={draftColor} strokeWidth={2 * k} /> : null}
    </svg>
  );
}
SheetOverlay.displayName = "SheetOverlay";
