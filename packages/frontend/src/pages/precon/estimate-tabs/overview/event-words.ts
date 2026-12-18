import { formatShortDate } from "@/lib/formatters";
import { DOCUMENT_KIND_LABEL } from "@/lib/tender-meta";

export type EventTone = "neutral" | "info" | "success" | "warning" | "danger";
export interface EventWords { label: string; tone: EventTone; detail: string | null }

const FIELD_WORDS: Record<string, string> = {
  country: "country", units: "units", contractBasis: "contract basis", dueAt: "price due", dueTimezone: "time zone",
  ownerId: "estimator", clientContact: "named contact", targetTrades: "trades", constraints: "constraints",
  clientName: "client", clientEmail: "client email", clientPhone: "client phone", location: "site", currency: "currency",
  title: "job title", brief: "scope of works",
};

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Plain words for the tender events. Returns null for an event this file does not know, so the caller keeps its own wording. */
export function tenderEventWords(type: string, metadata: unknown): EventWords | null {
  const meta = record(metadata);
  switch (type) {
    case "bid_decision": {
      const reason = text(meta["reason"]);
      const reviewOn = text(meta["reviewOn"]);
      if (meta["decision"] === "pursue") return { label: "Decided to pursue the estimate", tone: "success", detail: reason };
      if (meta["decision"] === "hold") return { label: reviewOn ? `Put on hold until ${formatShortDate(reviewOn)}` : "Put on hold", tone: "warning", detail: reason };
      return { label: "Declined the estimate", tone: "neutral", detail: reason };
    }
    case "tender_updated": {
      const fields = Array.isArray(meta["fields"]) ? (meta["fields"] as unknown[]).map((f) => FIELD_WORDS[String(f)] ?? String(f)) : [];
      return { label: "Basis updated", tone: "neutral", detail: fields.length > 0 ? `Changed: ${fields.join(", ")}` : null };
    }
    case "document_added": {
      const kind = text(meta["kind"]);
      const name = [text(meta["sheetCode"]), text(meta["revision"]) ? `Rev ${text(meta["revision"])}` : null].filter(Boolean).join(" ");
      const kindLabel = kind && kind in DOCUMENT_KIND_LABEL ? DOCUMENT_KIND_LABEL[kind as keyof typeof DOCUMENT_KIND_LABEL] : "Document";
      return { label: `${kindLabel} added to the register`, tone: "info", detail: name || null };
    }
    case "document_superseded":
      return { label: "A document was replaced by a newer revision", tone: "info", detail: null };
    case "basis_confirmed": {
      const count = typeof meta["documentCount"] === "number" ? meta["documentCount"] : null;
      return { label: "Document basis confirmed", tone: "success", detail: count !== null ? `${count} document${count === 1 ? "" : "s"}` : null };
    }
    default:
      return null;
  }
}
