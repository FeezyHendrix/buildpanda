import type { AttentionItem } from "@/api/tenders";
import { formatShortDate } from "@/lib/formatters";
import { dueState } from "@/lib/tender-meta";
import type { WorkspaceTabId } from "../../workspace/tabs";

export interface AttentionCopy {
  /** The affected thing first: a source, a count, a decision. */
  title: string;
  /** What it holds up, or why it matters. */
  detail: string;
  /** The button names what the person will do next. */
  action: string;
  tab: WorkspaceTabId;
  /** A place on the Overview itself that the action brings into view. */
  focus?: "decision" | "basis";
}

interface StaleSheet { sheetCode: string | null; label: string | null; fromRevision: string | null; toRevision: string | null }

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

function staleTitle(item: AttentionItem): string {
  const sheets = (Array.isArray(item.data["sheets"]) ? item.data["sheets"] : []) as StaleSheet[];
  const count = item.count ?? sheets.length;
  const first = sheets[0];
  if (count !== 1 || !first) return `${plural(count, "measured drawing has", "measured drawings have")} a newer revision`;
  const name = first.sheetCode ?? first.label ?? "A measured drawing";
  if (first.fromRevision && first.toRevision) return `${name} Rev ${first.toRevision} replaces Rev ${first.fromRevision}`;
  return `${name} has a newer revision`;
}

/** The words for one item in the attention queue. The server sends the facts; this is the only place they become sentences. */
export function attentionCopy(item: AttentionItem, now = new Date()): AttentionCopy {
  const { data } = item;
  const count = item.count ?? 0;
  switch (item.key) {
    case "bid_decision":
      return { title: "Decide whether to pursue this estimate", detail: "Pricing stays closed until a decision is recorded.", action: "Record decision", tab: "overview", focus: "decision" };
    case "hold_review": {
      const reason = text(data["reason"]);
      const on = text(data["reviewOn"]);
      return {
        title: on ? `The hold was due for review on ${formatShortDate(on)}` : "The hold is due for review",
        detail: reason ? `On hold because: ${reason}` : "Decide whether to pursue the estimate, keep it on hold or decline it.",
        action: "Review decision", tab: "overview", focus: "decision",
      };
    }
    case "due": {
      const dueAt = text(data["dueAt"]);
      const due = dueAt ? dueState(dueAt, text(data["dueTimezone"]), now) : null;
      if (data["overdue"] === true) {
        return { title: due ? `The price was due ${due.label}` : "The price is overdue", detail: "The deadline has passed. Agree a new date with the client, or record a decision on the estimate.", action: "Update due date", tab: "overview", focus: "basis" };
      }
      return { title: due ? `The price is due ${due.relative}` : "The price is due soon", detail: due ? `Deadline: ${due.label}.` : "Check what is still open before the deadline.", action: "Open the bill", tab: "boq" };
    }
    case "basis_unconfirmed":
      return { title: `${plural(count, "document is", "documents are")} not confirmed as the basis`, detail: "Confirm which drawings, specifications and addenda this price is based on.", action: "Confirm basis", tab: "documents" };
    case "basis_changed": {
      const added = number(data["added"]);
      const removed = number(data["removed"]);
      const parts = [added ? `${added} added` : null, removed ? `${removed} removed or replaced` : null].filter(Boolean).join(", ");
      return { title: "The documents changed after the basis was confirmed", detail: `${parts || "The set changed"} since the last confirmation. Review the set and confirm it again.`, action: "Review documents", tab: "documents" };
    }
    case "stale_takeoffs":
      return { title: staleTitle(item), detail: "Quantities measured on the old revision need review before they are priced.", action: "Review take-offs", tab: "takeoff" };
    case "unreviewed_quantities":
      return { title: `${plural(count, "quantity awaits", "quantities await")} review`, detail: "A quantity surveyor confirms each measured line before it is priced.", action: "Review quantities", tab: "takeoff" };
    case "start_pricing":
      return { title: "Start the bill of quantities", detail: "The decision to pursue is recorded. Bring in measured work or enter the first line by hand.", action: "Open the bill", tab: "boq" };
    case "unpriced_lines":
      return { title: `${plural(count, "line has", "lines have")} no rate`, detail: "A line without a rate adds nothing to the total, so the price may be short.", action: "Price lines", tab: "boq" };
    case "payment_schedule":
      return { title: `Payment stages total ${number(data["total"])}%`, detail: "They must total exactly 100% before the proposal can be sent.", action: "Fix payment stages", tab: "proposal" };
    case "client_changes": {
      const message = text(data["message"]);
      return { title: "The client asked for changes", detail: message ? `They wrote: "${message}"` : "Read the request, then start a revision.", action: "Open proposal", tab: "proposal" };
    }
    case "expiring": {
      const until = text(data["validUntil"]);
      const date = until ? formatShortDate(until) : null;
      return data["expired"] === true
        ? { title: date ? `The proposal expired on ${date}` : "The proposal has expired", detail: "The client can no longer accept it. Extend the date or send a new revision.", action: "Open proposal", tab: "proposal" }
        : { title: date ? `The proposal expires on ${date}` : "The proposal expires soon", detail: "After that date the client cannot accept it.", action: "Open proposal", tab: "proposal" };
    }
    case "convert":
      return { title: "The client accepted the proposal", detail: "Create the project to carry the price, stages and documents into delivery.", action: "Create project", tab: "proposal" };
  }
}
