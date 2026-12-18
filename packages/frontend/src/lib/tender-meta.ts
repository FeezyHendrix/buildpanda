import type { BadgeTone } from "@/components/atoms/badge";
import type { PlanDiscipline, ProposalStatus } from "@/api/proposals";
import type { BidDecision, ContractBasis, DocumentKind, EstimateView, MeasurementUnits } from "@/api/tenders";

// Words and small calculations for the estimator's side of a proposal:
// stage, deadline and document labels. No React in here.

export const ESTIMATE_VIEW_LABEL: Record<EstimateView, string> = {
  all: "All",
  undecided: "To decide",
  active: "In progress",
  sent: "With client",
  won: "Won",
  closed: "Closed",
};

export const CONTRACT_BASIS_LABEL: Record<ContractBasis, string> = {
  lump_sum: "Lump sum",
  remeasurement: "Remeasurement",
  cost_plus: "Cost plus",
  design_build: "Design and build",
  other: "Other",
};

export const UNITS_LABEL: Record<MeasurementUnits, string> = { metric: "Metric", imperial: "Imperial" };

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  drawing: "Drawing",
  specification: "Specification",
  addendum: "Addendum",
  boq: "Bill of quantities",
  other: "Other",
};

export const DISCIPLINE_LABEL: Record<PlanDiscipline, string> = {
  architectural: "Architectural",
  structural: "Structural",
  mep: "Building services",
  civil: "Civil",
  survey: "Survey",
  other: "Other",
};

const STATUS_STAGE: Record<ProposalStatus, { label: string; tone: BadgeTone }> = {
  New: { label: "In preparation", tone: "info" },
  Preparing: { label: "In preparation", tone: "info" },
  Revising: { label: "Revising", tone: "info" },
  Sent: { label: "With client", tone: "accent" },
  UnderReview: { label: "Client asked for changes", tone: "warning" },
  Accepted: { label: "Accepted", tone: "success" },
  Converted: { label: "Project created", tone: "success" },
  Lost: { label: "Lost", tone: "neutral" },
  Expired: { label: "Expired", tone: "neutral" },
};

const SETTLED: readonly ProposalStatus[] = ["Accepted", "Converted", "Lost", "Expired"];

/** One word for where an estimate stands: the bid decision first, then how far the offer has got. */
export function estimateStage(row: { status: ProposalStatus; bidDecision: BidDecision | null }): { label: string; tone: BadgeTone } {
  if (SETTLED.includes(row.status)) return STATUS_STAGE[row.status];
  if (row.bidDecision === null) return { label: "To decide", tone: "warning" };
  if (row.bidDecision === "hold") return { label: "On hold", tone: "neutral" };
  if (row.bidDecision === "decline") return { label: "Declined", tone: "neutral" };
  return STATUS_STAGE[row.status];
}

const HOUR = 3_600_000;

export interface DueState {
  /** "18 Dec 2026, 16:00 GMT+1" */
  label: string;
  /** "in 2 days", "3 hours overdue" */
  relative: string;
  tone: "calm" | "soon" | "overdue";
}

/** A deadline in its own time zone, with how far away it is. */
export function dueState(dueAt: string, timeZone: string | null, now = new Date()): DueState {
  const due = new Date(dueAt);
  const label = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
    timeZone: timeZone ?? undefined, timeZoneName: "short",
  }).format(due);
  const hours = (due.getTime() - now.getTime()) / HOUR;
  const size = Math.abs(hours);
  const span = size < 1 ? "under an hour" : size < 48 ? `${Math.round(size)} hour${Math.round(size) === 1 ? "" : "s"}` : `${Math.round(size / 24)} days`;
  return {
    label,
    relative: hours < 0 ? `${span} overdue` : `in ${span}`,
    tone: hours < 0 ? "overdue" : hours <= 72 ? "soon" : "calm",
  };
}

function zoneParts(instant: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  return Object.fromEntries(parts.filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
}

/** The value a datetime-local input shows for an instant, read in a time zone: "2026-12-18T16:00". */
export function toZonedInput(iso: string, timeZone: string): string {
  const p = zoneParts(new Date(iso), timeZone);
  const two = (n: number | undefined) => String(n ?? 0).padStart(2, "0");
  return `${p["year"]}-${two(p["month"])}-${two(p["day"])}T${two(p["hour"])}:${two(p["minute"])}`;
}

/** The instant a datetime-local value means in a time zone. Two passes settle the offset across a clock change. */
export function fromZonedInput(local: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall;
  for (let pass = 0; pass < 2; pass++) {
    const p = zoneParts(new Date(guess), timeZone);
    const shown = Date.UTC(p["year"] ?? y, (p["month"] ?? mo) - 1, p["day"] ?? d, p["hour"] ?? h, p["minute"] ?? mi);
    guess += wall - shown;
  }
  return new Date(guess).toISOString();
}

/** The person's own zone first, then the zones BuildPanda's customers work in. */
export function timeZoneOptions(): string[] {
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return [...new Set([own, "Africa/Lagos", "Africa/Accra", "Africa/Nairobi", "Africa/Johannesburg", "Africa/Cairo", "Europe/London", "UTC"])];
}

const DISCIPLINE_BY_PREFIX: Record<string, PlanDiscipline> = { A: "architectural", S: "structural", M: "mep", E: "mep", P: "mep", C: "civil" };

export interface ParsedDocumentName {
  title: string;
  kind: DocumentKind;
  sheetCode: string | null;
  revision: string | null;
  discipline: PlanDiscipline | null;
}

/**
 * A first reading of a file name such as "A-101 Rev B Ground floor plan.pdf".
 * It only pre-fills the register; the person can correct every field.
 */
export function parseDocumentName(fileName: string): ParsedDocumentName {
  const dot = fileName.lastIndexOf(".");
  const extension = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : "";
  let rest = (dot > 0 ? fileName.slice(0, dot) : fileName).replace(/[_]+/g, " ").trim();

  const kind: DocumentKind = ["xlsx", "xls", "csv"].includes(extension)
    ? "boq"
    : /\baddend/i.test(rest)
      ? "addendum"
      : /\bspec/i.test(rest)
        ? "specification"
        : ["pdf", "dwg", "png", "jpg", "jpeg", "webp"].includes(extension)
          ? "drawing"
          : "other";

  let revision: string | null = null;
  const rev = /\brev(?:ision)?[\s.-]*([a-z0-9]{1,3})\b/i.exec(rest);
  if (rev) {
    revision = rev[1]!.toUpperCase();
    rest = `${rest.slice(0, rev.index)} ${rest.slice(rev.index + rev[0].length)}`;
  }

  let sheetCode: string | null = null;
  let discipline: PlanDiscipline | null = null;
  if (kind === "drawing") {
    const code = /^\s*([a-z]{1,3})[\s-]?(\d{2,4}[a-z]?)\b/i.exec(rest);
    if (code) {
      sheetCode = `${code[1]!.toUpperCase()}-${code[2]!.toUpperCase()}`;
      discipline = DISCIPLINE_BY_PREFIX[code[1]!.charAt(0).toUpperCase()] ?? null;
      rest = rest.slice(code[0].length);
    }
  }

  const title = rest.replace(/^[\s\-–.]+|[\s\-–.]+$/g, "").replace(/\s{2,}/g, " ");
  return { title: title || fileName, kind, sheetCode, revision, discipline };
}
