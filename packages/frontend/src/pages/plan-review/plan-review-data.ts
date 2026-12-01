import type { ProjectDocument } from "@/lib/project-types";
import { documentVersionViewUrl } from "@/hooks/use-documents";

export type SheetKind = "image" | "pdf" | "other";

export const SHEET_KIND = {
  IMAGE: "image",
  PDF: "pdf",
  OTHER: "other",
} as const satisfies Record<string, SheetKind>;

const PLAN_GROUP = "plan";
const PDF_EXTENSION = "pdf";

export interface Sheet {
  id: string;
  code: string;
  title: string;
  revision: string;
  scale: string | null;
  kind: SheetKind;
  src: string | null;
  alt: string;
  /** Null for the bundled demo sheets, which have no project document behind them. */
  documentId: string | null;
  documentVersionId: string | null;
}

/** Calibration belongs to one page of one document revision. */
export function sheetPageKey(sheet: Sheet, page: number): string {
  return `${sheet.documentVersionId ?? sheet.id}:${page}`;
}

export interface Pt {
  x: number;
  y: number;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ── Measurement ────────────────────────────────────────────────────────────
// Sheet coordinates are percentages. For scaled mock sheets we assume an
// Arch D sheet (36" wide) so % → drawing inches → real feet via the scale
// ratio (1/4" = 1'-0" means 1 drawing inch = 48 real inches). Real uploads
// carry no calibrated scale, so distances fall back to % of sheet width.
const SHEET_WIDTH_IN = 36;

function scaleFactor(scale: string | null): number | null {
  if (!scale) return null;
  const match = scale.match(/1\/(\d+)"\s*=\s*1'/);
  if (!match) return null;
  const denom = Number(match[1]);
  return Number.isFinite(denom) && denom > 0 ? denom * 12 : null;
}

export interface DetectedScale {
  label: string;
  feetPerPct: number;
}

// Reads the scale off the sheet's own title block, the way a QS does. An
// architectural note (1/4" = 1'-0") means a/b paper inches span one real foot,
// so one paper inch spans b/a feet; an engineering note (1" = 20') states feet
// per paper inch directly; a metric ratio (1:100) means one paper inch spans
// 100 real inches. Multiplying by the page's true paper width (PDF points /
// 72) converts that to feet per 1% of sheet width, the unit the markup layer
// measures in. Quote characters are matched in both ASCII and typographic
// forms because pdf.js normalizes ' to ’ during text extraction.
const ARCHITECTURAL_SCALE = /(\d+)\s*\/\s*(\d+)\s*["”]?\s*=\s*1\s*['’]/;
const ENGINEERING_SCALE = /(?<![\d/])(\d+(?:\.\d+)?)\s*["”]\s*=\s*(\d+(?:\.\d+)?)\s*['’]/;
const METRIC_SCALE = /1\s*:\s*(\d{2,4})\b/;

export function parseSheetScale(text: string, pageWidthPt: number): DetectedScale | null {
  const paperInches = pageWidthPt / 72;
  if (paperInches <= 0) return null;

  const toDetected = (label: string, feetPerPaperInch: number): DetectedScale => ({
    label,
    feetPerPct: (feetPerPaperInch * paperInches) / 100,
  });

  const architectural = text.match(ARCHITECTURAL_SCALE);
  if (architectural) {
    const numerator = Number(architectural[1]);
    const denominator = Number(architectural[2]);
    if (numerator > 0 && denominator > 0) {
      return toDetected(`${numerator}/${denominator}" = 1'-0"`, denominator / numerator);
    }
  }

  const engineering = text.match(ENGINEERING_SCALE);
  if (engineering) {
    const paperUnits = Number(engineering[1]);
    const realFeet = Number(engineering[2]);
    if (paperUnits > 0 && realFeet > 0) {
      return toDetected(`${paperUnits}" = ${realFeet}'`, realFeet / paperUnits);
    }
  }

  const metric = text.match(METRIC_SCALE);
  if (metric) {
    const ratio = Number(metric[1]);
    if (ratio > 0) {
      return toDetected(`1:${ratio}`, ratio / 12);
    }
  }

  return null;
}

export function measureLabel(a: Pt, b: Pt, scale: string | null, aspect: number, customFtPerPct?: number): string {
  const dxPct = b.x - a.x;
  const dyPct = (b.y - a.y) * aspect;
  const distPct = Math.hypot(dxPct, dyPct);

  if (customFtPerPct) {
    return formatFeetInches(distPct * customFtPerPct);
  }

  const factor = scaleFactor(scale);
  if (factor === null) return `${distPct.toFixed(1)}% of sheet`;
  const realInches = (distPct / 100) * SHEET_WIDTH_IN * factor;
  return formatFeetInches(realInches / 12);
}

function formatFeetInches(decimalFeet: number): string {
  const totalInches = Math.round(decimalFeet * 12);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return inches === 12 ? `${feet + 1}'-0"` : `${feet}'-${inches}"`;
}

// ── Real project plans → sheets ────────────────────────────────────────────

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"]);

function sheetKind(fileName: string): SheetKind {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (IMAGE_EXTS.has(ext)) return SHEET_KIND.IMAGE;
  if (ext === PDF_EXTENSION) return SHEET_KIND.PDF;
  return SHEET_KIND.OTHER;
}

export function adaptPlanDocuments(documents: ProjectDocument[], projectId: string): Sheet[] {
  return documents
    .filter((d) => d.group === PLAN_GROUP)
    .map((doc, index) => ({
      id: doc.id,
      code: `P-${String(index + 1).padStart(2, "0")}`,
      title: doc.fileName,
      revision: doc.versionNo > 0 ? `v${doc.versionNo}` : "v1",
      scale: null,
      kind: sheetKind(doc.fileName),
      src: doc.currentVersionId ? documentVersionViewUrl(projectId, doc.id, doc.currentVersionId) : null,
      alt: `Plan sheet ${doc.fileName}, ${doc.category}`,
      documentId: doc.id,
      documentVersionId: doc.currentVersionId,
    }));
}
