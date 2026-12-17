import { escapeHtml } from "../../lib/email-templates.ts";
import type { EntryRecords } from "./types.ts";

const span = (from: string | null, to: string | null) => (from || to ? ` (${from ?? "?"} to ${to ?? "?"})` : "");

/** The entry's visitors and escalations as HTML, placed under its text in the day report. */
export function entryRecordsHtml(records: EntryRecords): string {
  const parts: string[] = [];
  if (records.visitors.length > 0) {
    const items = records.visitors.map((v) => {
      const who = [v.name, v.company].filter(Boolean).map((s) => escapeHtml(s!)).join(", ");
      const why = v.purpose ? `: ${escapeHtml(v.purpose)}` : "";
      return `<li>${who}${escapeHtml(span(v.timeIn, v.timeOut))}${why}</li>`;
    });
    parts.push(`<h3>Visitors</h3><ul>${items.join("")}</ul>`);
  }
  if (records.escalations.length > 0) {
    const items = records.escalations.map((e) => {
      const urgent = e.priority === "urgent" ? "<strong>Urgent.</strong> " : "";
      const to = escapeHtml(e.escalatedToName ?? "the project managers");
      const state = e.status === "resolved"
        ? ` Resolved by ${escapeHtml(e.resolvedByName ?? "someone")}: ${escapeHtml(e.resolution ?? "")}`
        : " Open.";
      const details = e.details ? ` ${escapeHtml(e.details)}` : "";
      return `<li>${urgent}<strong>${escapeHtml(e.title)}</strong>.${details} Escalated to ${to}.${state}</li>`;
    });
    parts.push(`<h3>Escalations</h3><ul>${items.join("")}</ul>`);
  }
  return parts.join("");
}
