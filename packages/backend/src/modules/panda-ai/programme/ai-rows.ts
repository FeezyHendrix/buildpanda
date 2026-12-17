import { z } from "zod";
import type { DependencyType, ParsedProgramme, ProgrammeDependency, ProgrammeTask } from "./parser.ts";

/** One row of a programme as Panda AI copied it from the page. */
export const aiRowSchema = z.object({
  id: z.union([z.string(), z.number()]).nullable().optional(),
  wbs: z.union([z.string(), z.number()]).nullable().optional(),
  name: z.string(),
  level: z.number().nullable().optional(),
  start: z.string().nullable().optional(),
  finish: z.string().nullable().optional(),
  durationDays: z.number().nullable().optional(),
  percentComplete: z.number().nullable().optional(),
  predecessors: z.union([z.string(), z.number()]).nullable().optional(),
  milestone: z.boolean().nullable().optional(),
  summary: z.boolean().nullable().optional(),
});
export type AiRow = z.infer<typeof aiRowSchema>;

export const aiPageSchema = z.object({
  projectName: z.string().nullable().optional(),
  rows: z.array(aiRowSchema),
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UNIT_DAYS: Record<string, number> = { d: 1, w: 5, mo: 20, h: 1 / 8 };
// "3", "3FS", "5SS+2 days", "12FF-1w", "4.2 FS + 3d"
const PREDECESSOR = /^([A-Za-z]?\d+(?:\.\d+)*)\s*(FS|SS|FF|SF)?\s*(?:([+-])\s*(\d+(?:\.\d+)?)\s*([a-z]*))?$/i;

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

function isoDate(value: string | null | undefined): string | null {
  const v = text(value);
  if (!ISO_DATE.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function unitDays(unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith("mo")) return UNIT_DAYS.mo!;
  if (u.startsWith("w")) return UNIT_DAYS.w!;
  if (u.startsWith("h")) return UNIT_DAYS.h!;
  return UNIT_DAYS.d!;
}

/** The predecessor column as printed, read exactly; links to rows not in the file are dropped. */
export function parsePredecessors(raw: string, knownIds: Set<string>): { links: ProgrammeDependency[]; dropped: number } {
  const links: ProgrammeDependency[] = [];
  let dropped = 0;
  for (const part of raw.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
    const m = PREDECESSOR.exec(part);
    if (!m || !knownIds.has(m[1]!)) {
      dropped++;
      continue;
    }
    const lag = m[4] ? Number(m[4]) * unitDays(m[5] ?? "d") * (m[3] === "-" ? -1 : 1) : 0;
    links.push({ refId: m[1]!, type: (m[2]?.toUpperCase() ?? "FS") as DependencyType, lagDays: Math.round(lag * 10) / 10 });
  }
  return { links, dropped };
}

const INDENT_TOLERANCE_PT = 3;
const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Outline levels from indentation: each row's name is found among the page's
 * cells, in document order, and the distinct positions its names start at
 * become levels 1, 2, 3. Null when too few names are found or nothing is indented.
 */
export function indentLevels(names: string[], cells: { x: number; text: string }[]): (number | null)[] | null {
  if (cells.length === 0 || names.length === 0) return null;
  const texts = cells.map((c) => normalise(c.text));
  let cursor = 0;
  const xs = names.map((name) => {
    const target = normalise(name);
    for (let i = cursor; i < cells.length; i++) {
      // A long name can wrap; its first printed line is then a prefix of it.
      if (texts[i] === target || (texts[i]!.length >= 8 && target.startsWith(texts[i]!))) {
        cursor = i + 1;
        return cells[i]!.x;
      }
    }
    return null;
  });
  const found = xs.filter((x): x is number => x !== null);
  if (found.length < names.length * 0.8) return null;
  const stops: number[] = [];
  for (const x of [...found].sort((a, b) => a - b)) {
    if (stops.length === 0 || x - stops[stops.length - 1]! > INDENT_TOLERANCE_PT) stops.push(x);
  }
  if (stops.length < 2) return null;
  return xs.map((x) => (x === null ? null : stops.filter((stop) => stop <= x + INDENT_TOLERANCE_PT).length));
}

/** Outline numbers (1, 1.1, 1.2, 2) from indent levels, for a file that prints no WBS column. */
export function outlineNumbers(levels: number[]): string[] {
  const counters: number[] = [];
  return levels.map((level) => {
    const depth = Math.max(1, Math.min(level, counters.length + 1));
    counters.length = depth;
    counters[depth - 1] = (counters[depth - 1] ?? 0) + 1;
    return counters.join(".");
  });
}

/**
 * Turns the rows Panda AI copied into the same shape a Microsoft Project file
 * produces, so phases, summaries and links are built by the one structuring path.
 */
export function rowsToProgramme(rows: AiRow[], projectNameHint: string | null): { parsed: ParsedProgramme; warnings: string[] } {
  const warnings: string[] = [];
  const named = rows.filter((r) => text(r.name));
  let projectName = projectNameHint;
  let skipped = rows.length - named.length;

  // A row above everything else (Microsoft Project's project summary) names the
  // project; kept as a row it would swallow every activity into one phase.
  let body = named.map((r) => ({ ...r, level: Math.max(1, Math.round(r.level ?? (text(r.wbs).split(".").length || 1))) }));
  const first = body[0];
  if (body.length > 1 && first && body.slice(1).every((r) => r.level > first.level)) {
    projectName = text(first.name) || projectName;
    body = body.slice(1).map((r) => ({ ...r, level: r.level - first.level }));
    skipped++;
  }

  const allHaveWbs = body.every((r) => /^\d+(\.\d+)*$/.test(text(r.wbs)));
  const wbsCodes = allHaveWbs ? body.map((r) => text(r.wbs)) : outlineNumbers(body.map((r) => r.level));
  const refIds = body.map((r, i) => text(r.id) || `r${i + 1}`);
  const knownIds = new Set(refIds);

  let undated = 0;
  let droppedLinks = 0;
  let reversed = 0;
  const tasks: ProgrammeTask[] = body.map((row, i) => {
    let start = isoDate(row.start);
    let finish = isoDate(row.finish);
    if (start && finish && finish < start) {
      [start, finish] = [finish, start];
      reversed++;
    }
    if (!start && !finish) undated++;
    const { links, dropped } = row.predecessors ? parsePredecessors(text(row.predecessors), knownIds) : { links: [], dropped: 0 };
    droppedLinks += dropped;
    const level = allHaveWbs ? wbsCodes[i]!.split(".").length : row.level;
    const nextLevel = body[i + 1] ? (allHaveWbs ? wbsCodes[i + 1]!.split(".").length : body[i + 1]!.level) : 0;
    const durationDays = typeof row.durationDays === "number" && row.durationDays >= 0 ? row.durationDays : null;
    return {
      refId: refIds[i]!,
      wbs: wbsCodes[i]!,
      outlineLevel: level,
      name: text(row.name),
      isSummary: Boolean(row.summary) || nextLevel > level,
      isMilestone: Boolean(row.milestone) || durationDays === 0,
      start,
      finish,
      durationDays,
      percentComplete: Math.max(0, Math.min(100, row.percentComplete ?? 0)),
      predecessors: links,
      cost: 0,
    };
  });

  if (undated > 0) warnings.push(`${undated} ${undated === 1 ? "activity has" : "activities have"} no dates in the file. Set them after the project is created.`);
  if (reversed > 0) warnings.push(`${reversed} ${reversed === 1 ? "activity was" : "activities were"} read with the finish before the start; the two dates were swapped. Check them against the file.`);
  if (droppedLinks > 0) warnings.push(`${droppedLinks} predecessor ${droppedLinks === 1 ? "link points" : "links point"} to a row that is not in the file and ${droppedLinks === 1 ? "was" : "were"} left out.`);

  const dates = tasks.flatMap((t) => [t.start, t.finish]).filter((d): d is string => d !== null).sort();
  return {
    parsed: {
      projectName,
      start: dates[0] ?? null,
      finish: dates[dates.length - 1] ?? null,
      tasks,
      sourceTaskCount: tasks.length,
      skippedTaskCount: skipped,
    },
    warnings,
  };
}
