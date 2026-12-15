import { z } from "zod";
import { chatJsonValidated, type LlmMessage } from "../../lib/llm.ts";
import { DOCUMENT_COLUMNS, DOCUMENT_KINDS } from "./document-types.ts";
import type { DocumentColumn, DocumentKind, DocumentLine, DocumentPlan, DocumentSection, DocumentStatus, Measurement } from "./document-types.ts";

// Read generously, then normalise: a model that says "Quotation" for the kind,
// lists a column this document does not have, or leaves a note null has still
// planned a usable document. Only a plan with no sections is refused.
const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => (value ?? "").trim().slice(0, max));
// Some models key the sections by heading ({"Cabinets": {"rowIds": [...]}})
// where a list was asked for. It says the same thing, so read it the same way.
function sectionsAsList(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.entries(value as Record<string, unknown>).map(([heading, body]) =>
    Array.isArray(body) ? { heading, rowIds: body } : { heading, ...(body as Record<string, unknown>) },
  );
}

const rawPlanSchema = z.object({
  title: text(120),
  kind: text(40),
  intro: text(600),
  notes: text(800),
  columns: z.array(z.unknown()).nullish().transform((value) => value ?? []),
  sections: z
    .preprocess(sectionsAsList, z.array(
      z.object({
        heading: text(80),
        rowIds: z.array(z.union([z.string(), z.number()])).nullish().transform((ids) => (ids ?? []).map(String)),
      }),
    ).min(1).max(60)),
});

const KIND_WORDS: [RegExp, DocumentKind][] = [
  [/quot|estimate|price/i, "quote"],
  [/order|purchase|cutting|supplier/i, "order"],
  [/schedule|list|quantit/i, "schedule"],
];

export function normalisePlan(raw: z.infer<typeof rawPlanSchema>): DocumentPlan {
  const known = new Set<string>(DOCUMENT_COLUMNS);
  const kind = (DOCUMENT_KINDS as readonly string[]).includes(raw.kind) ? (raw.kind as DocumentKind) : (KIND_WORDS.find(([word]) => word.test(raw.kind))?.[1] ?? "custom");
  return {
    title: raw.title || "Document",
    kind,
    intro: raw.intro,
    notes: raw.notes,
    columns: raw.columns.map((c) => String(c).toLowerCase()).filter((c): c is DocumentColumn => known.has(c)),
    sections: raw.sections.map((s) => ({ heading: s.heading || "Items", rowIds: s.rowIds })),
  };
}

export type DocumentLlm = (messages: LlmMessage[]) => Promise<DocumentPlan | null>;

export const defaultDocumentLlm: DocumentLlm = async (messages) => {
  const result = await chatJsonValidated(messages, rawPlanSchema);
  return result ? normalisePlan(result.data) : null;
};

const SYSTEM = `You plan a document from measurements taken off construction or interior drawings.
You decide the structure and the words. You never write a quantity, a rate, an amount or a total: the system fills every figure from the measurement record.
Return JSON in exactly this shape: {"title":"...","kind":"quote","intro":"...","notes":"...","columns":["quantity","rate","amount"],"sections":[{"heading":"...","rowIds":["m1","m2"]}]}. "sections" is a list.
- "kind": "schedule" (a list of items and sizes), "quote" (priced, for a client), "order" (for a supplier or workshop) or "custom".
- "columns": which of "quantity","rate","amount","drawing" to show beside each description. A quote shows quantity, rate and amount. An order or a cutting list shows quantity and never rate or amount.
- "sections": group the measurements the way the request asks; otherwise by their group. Each section lists "rowIds" taken only from the ids given. Leave out measurements the request excludes. Use every other measurement exactly once.
- "intro" and "notes": "" unless the request asks for a message, terms or a note; then one or two plain sentences. No filler such as "this document outlines". State no figures in them. Invent no names, dates, prices or terms.
- "title": what the person would call this document, under 8 words.`;

/** Short ids keep the model from garbling a uuid; the caller maps them back. */
export function planMessages(request: string, measurements: Measurement[]): { messages: LlmMessage[]; idByAlias: Map<string, string> } {
  const idByAlias = new Map<string, string>();
  const listed = measurements.map((m, index) => {
    const alias = `m${index + 1}`;
    idByAlias.set(alias, m.rowId);
    return { id: alias, description: m.description, group: m.group, unit: m.unit, priced: m.rate !== null, drawing: m.drawing };
  });
  return {
    idByAlias,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: JSON.stringify({ request, measurements: listed }) },
    ],
  };
}

const lineOf = (m: Measurement): DocumentLine => ({
  rowId: m.rowId,
  version: m.version,
  description: m.description,
  qty: m.qty,
  unit: m.unit,
  rate: m.rate,
  amount: m.amount,
  drawing: m.drawing,
});

/**
 * Turn the plan into sections of real lines. Ids the model made up are
 * dropped, a measurement named twice is kept once, and a plan that names
 * nothing usable falls back to every measurement under its own group, so a
 * request always yields a document of real figures.
 */
export function resolvePlan(plan: DocumentPlan, idByAlias: Map<string, string>, measurements: Measurement[]): { columns: DocumentColumn[]; sections: DocumentSection[] } {
  const byId = new Map(measurements.map((m) => [m.rowId, m]));
  const used = new Set<string>();
  const sections: DocumentSection[] = [];
  for (const section of plan.sections) {
    const lines: DocumentLine[] = [];
    for (const alias of section.rowIds) {
      const rowId = idByAlias.get(alias) ?? alias;
      const measurement = byId.get(rowId);
      if (!measurement || used.has(rowId)) continue;
      used.add(rowId);
      lines.push(lineOf(measurement));
    }
    if (lines.length > 0) sections.push({ heading: section.heading.trim(), lines });
  }
  const columns = [...new Set(plan.columns)];
  if (sections.length > 0) return { columns, sections };
  return { columns: columns.length > 0 ? columns : ["quantity"], sections: groupedSections(measurements) };
}

export function groupedSections(measurements: Measurement[]): DocumentSection[] {
  const byGroup = new Map<string, DocumentLine[]>();
  for (const m of measurements) {
    const name = m.group?.trim() || "Measurements";
    const lines = byGroup.get(name);
    if (lines) lines.push(lineOf(m));
    else byGroup.set(name, [lineOf(m)]);
  }
  return [...byGroup.entries()].map(([heading, lines]) => ({ heading, lines }));
}

/** Take each line's figures again from the measurements; a line whose measurement is gone leaves the document. */
export function refreshSections(sections: DocumentSection[], measurements: Measurement[]): DocumentSection[] {
  const byId = new Map(measurements.map((m) => [m.rowId, m]));
  return sections
    .map((section) => ({ heading: section.heading, lines: section.lines.flatMap((line) => (byId.has(line.rowId) ? [lineOf(byId.get(line.rowId)!)] : [])) }))
    .filter((section) => section.lines.length > 0);
}

export function documentStatus(sections: DocumentSection[], refreshedAt: Date, measurements: Measurement[]): DocumentStatus {
  const byId = new Map(measurements.map((m) => [m.rowId, m]));
  const held = new Set<string>();
  let changed = 0;
  let removed = 0;
  for (const line of sections.flatMap((s) => s.lines)) {
    held.add(line.rowId);
    const current = byId.get(line.rowId);
    if (!current) removed += 1;
    else if (current.version !== line.version) changed += 1;
  }
  // only measurements made after the document count as new: one it left out on purpose is not a change
  const added = measurements.filter((m) => !held.has(m.rowId) && m.createdAt !== null && new Date(m.createdAt) > refreshedAt).length;
  return { upToDate: changed + removed + added === 0, changed, removed, added };
}

export function documentTotal(columns: DocumentColumn[], lines: DocumentLine[]): number | null {
  if (!columns.includes("amount")) return null;
  const priced = lines.filter((l) => l.amount !== null);
  // two decimals is what the record stores; the sum must not drift past it
  return priced.length === 0 ? null : Math.round(priced.reduce((sum, l) => sum + (l.amount ?? 0), 0) * 100) / 100;
}
