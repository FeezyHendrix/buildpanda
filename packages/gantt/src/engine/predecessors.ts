import { LINK_TYPES, type Link, type LinkType } from "./types.ts";

const PART = /^(\d+)\s*(FS|SS|FF|SF)?\s*(?:([+-])\s*(\d+)\s*(?:d|day|days|wd|ed)?)?$/i;

export interface ParsedPredecessors {
  links: Link[];
  /** Pieces that could not be read, for the message shown to the person typing. */
  invalid: string[];
}

/**
 * Reads the Predecessors column as Microsoft Project writes it: row numbers
 * separated by commas, each with an optional link type and lag, such as
 * "3", "3FS+2d", "5SS", "7FF-1d". `idForRow` turns a row number into a task id.
 */
export function parsePredecessors(text: string, idForRow: (row: number) => string | undefined): ParsedPredecessors {
  const links: Link[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[,;]/)) {
    const part = raw.trim();
    if (!part) continue;
    const match = PART.exec(part);
    const id = match ? idForRow(Number(match[1])) : undefined;
    if (!match || !id) {
      invalid.push(part);
      continue;
    }
    const type = (match[2]?.toUpperCase() ?? "FS") as LinkType;
    const lag = match[4] ? Number(match[4]) * (match[3] === "-" ? -1 : 1) : 0;
    if (!LINK_TYPES.includes(type)) invalid.push(part);
    else if (!links.some((l) => l.predecessorId === id)) links.push({ predecessorId: id, type, lag });
  }
  return { links, invalid };
}

/** The Predecessors column text: "3", "3SS+2d". A plain finish-to-start link shows its row number alone. */
export function formatPredecessors(links: readonly Link[], rowForId: (id: string) => number | undefined): string {
  return links
    .flatMap((link) => {
      const row = rowForId(link.predecessorId);
      if (row === undefined) return [];
      const type = link.type === "FS" && link.lag === 0 ? "" : link.type;
      const lag = link.lag === 0 ? "" : `${link.lag > 0 ? "+" : ""}${link.lag}d`;
      return [`${row}${type}${lag}`];
    })
    .join(", ");
}
