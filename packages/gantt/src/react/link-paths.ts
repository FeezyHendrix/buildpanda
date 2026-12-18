import type { LinkType } from "../engine/types.ts";

export interface BarBox {
  /** Left edge of the work. */
  x1: number;
  /** Right edge of the work. */
  x2: number;
  /** Vertical middle of the bar. */
  y: number;
  /** Half the bar's height. */
  half: number;
}

export interface LinkPath {
  d: string;
  /** Where the arrowhead sits and which way it points. */
  arrow: { x: number; y: number; dir: "right" | "left" | "down" | "up" };
}

const OUT = 8;

/**
 * The elbow connector Microsoft Project draws. A finish-to-start link to a later
 * task runs along from the end of the first bar and drops onto the top of the
 * next one; anything that has to double back steps out, crosses between the
 * rows, and comes into the bar from the side.
 */
export function linkPath(type: LinkType, from: BarBox, to: BarBox): LinkPath {
  const fromEnd = type === "FS" || type === "FF";
  const toStart = type === "FS" || type === "SS";
  const sx = fromEnd ? from.x2 : from.x1;
  const tx = toStart ? to.x1 : to.x2;
  const down = to.y > from.y;
  const between = down ? to.y - to.half - 4 : to.y + to.half + 4;

  if (type === "FS") {
    const drop = Math.max(tx + 6, sx + OUT);
    if (drop <= to.x2 - 2 && Math.abs(to.y - from.y) > from.half) {
      const edge = down ? to.y - to.half : to.y + to.half;
      return { d: `M${sx},${from.y} H${drop} V${edge}`, arrow: { x: drop, y: edge, dir: down ? "down" : "up" } };
    }
    return {
      d: `M${sx},${from.y} H${sx + OUT} V${between} H${tx - OUT} V${to.y} H${tx}`,
      arrow: { x: tx, y: to.y, dir: "right" },
    };
  }
  if (type === "SS") {
    const lane = Math.min(sx, tx) - OUT;
    return { d: `M${sx},${from.y} H${lane} V${to.y} H${tx}`, arrow: { x: tx, y: to.y, dir: "right" } };
  }
  if (type === "FF") {
    const lane = Math.max(sx, tx) + OUT;
    return { d: `M${sx},${from.y} H${lane} V${to.y} H${tx}`, arrow: { x: tx, y: to.y, dir: "left" } };
  }
  // SF: from the start of the first back to the end of the next.
  return {
    d: `M${sx},${from.y} H${sx - OUT} V${between} H${tx + OUT} V${to.y} H${tx}`,
    arrow: { x: tx, y: to.y, dir: "left" },
  };
}

/** A small filled triangle with its tip at the point. */
export function arrowHead(arrow: LinkPath["arrow"], size = 4): string {
  const { x, y } = arrow;
  switch (arrow.dir) {
    case "down": return `M${x - size},${y - size * 1.5} L${x + size},${y - size * 1.5} L${x},${y} Z`;
    case "up": return `M${x - size},${y + size * 1.5} L${x + size},${y + size * 1.5} L${x},${y} Z`;
    case "left": return `M${x + size * 1.5},${y - size} L${x + size * 1.5},${y + size} L${x},${y} Z`;
    default: return `M${x - size * 1.5},${y - size} L${x - size * 1.5},${y + size} L${x},${y} Z`;
  }
}
