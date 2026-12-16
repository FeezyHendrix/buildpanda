import type { DocumentKind, DocumentStatus, TakeoffDocument } from "../api/takeoff-documents.ts";

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  schedule: "Schedule",
  quote: "Quote",
  order: "Order list",
  custom: "Document",
};

/** "Up to date", or what moved since the document was made, in the fewest words. */
export function statusLabel(status: DocumentStatus): string {
  if (status.upToDate) return "Up to date";
  const parts: string[] = [];
  if (status.changed > 0) parts.push(`${status.changed} changed`);
  if (status.removed > 0) parts.push(`${status.removed} removed`);
  if (status.added > 0) parts.push(`${status.added} new`);
  return `${parts.join(", ")} since`;
}

const cell = (value: string | number | null): string => {
  const text = value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The document as a spreadsheet-ready file: one row per line, the figures exactly as shown. */
export function documentCsv(document: TakeoffDocument): string {
  const rows: (string | number | null)[][] = [["Section", "Description", "Quantity", "Unit", "Rate", "Amount", "Drawing"]];
  for (const section of document.sections) {
    for (const line of section.lines) rows.push([section.heading, line.description, line.qty, line.unit, line.rate, line.amount, line.drawing]);
  }
  return rows.map((row) => row.map(cell).join(",")).join("\n");
}
