import { PERCENT_TOLERANCE } from "./terms-service.ts";
import type {
  AttentionItem,
  AttentionSeverity,
  Basis,
  Estimate,
  EstimateItem,
  PaymentScheduleItem,
  Proposal,
  ProposalPlan,
  ProposalStatus,
} from "./types.ts";

// What needs a person on a tender, worked out from records that already
// exist. Pure: the service gathers the facts, this decides what they mean.
// It states facts only; the words a person reads are written by the client.

const OPEN: ProposalStatus[] = ["New", "Preparing", "Revising", "UnderReview"];
const FINISHED: ProposalStatus[] = ["Accepted", "Converted", "Lost", "Expired"];
const HOUR = 60 * 60 * 1000;
const DUE_SOON_HOURS = 72;
const EXPIRING_DAYS = 3;
const MAX_SHEETS = 5;
const RANK: Record<AttentionSeverity, number> = { blocker: 0, warning: 1, info: 2 };

/** A take-off as the attention queue needs it: is its drawing replaced, and how many lines still wait for review. */
export interface AttentionTakeoff {
  id: string;
  planId: string | null;
  supersededBy: string | null;
  stale?: { newerPlanId: string; newerRevision: string | null } | null;
  lines?: { awaiting: number };
}

export interface AttentionFacts {
  proposal: Proposal;
  basis: Basis;
  plans: Pick<ProposalPlan, "id" | "sheetCode" | "label" | "revision">[];
  /** The newest revision that is not superseded, or null when the tender has never been priced. */
  estimate: Pick<Estimate, "status" | "responseMessage"> | null;
  /** Lines and stages of that revision while it is a Draft; empty otherwise. */
  items: Pick<EstimateItem, "unitRate">[];
  schedule: Pick<PaymentScheduleItem, "percent">[];
  takeoffs: AttentionTakeoff[];
  now: Date;
}

export function attentionItems(facts: AttentionFacts): AttentionItem[] {
  const { proposal, basis, estimate, now } = facts;
  const items: AttentionItem[] = [];
  const add = (key: AttentionItem["key"], severity: AttentionSeverity, rest: Partial<Pick<AttentionItem, "count" | "blocks" | "data">> = {}) =>
    items.push({ key, severity, count: rest.count ?? null, blocks: rest.blocks ?? null, data: rest.data ?? {} });

  const open = OPEN.includes(proposal.status);
  const setAside = proposal.bidDecision === "hold" || proposal.bidDecision === "decline";

  if (proposal.bidDecision === null && !FINISHED.includes(proposal.status)) add("bid_decision", "blocker", { blocks: "pricing" });

  if (proposal.bidDecision === "hold" && proposal.bidReviewOn && proposal.bidReviewOn <= now.toISOString().slice(0, 10)) {
    add("hold_review", "warning", { data: { reviewOn: proposal.bidReviewOn, reason: proposal.bidDecisionReason } });
  }

  if (proposal.dueAt && open && !setAside) {
    const left = new Date(proposal.dueAt).getTime() - now.getTime();
    if (left <= DUE_SOON_HOURS * HOUR) {
      add("due", left < 0 ? "blocker" : "warning", { data: { dueAt: proposal.dueAt, dueTimezone: proposal.dueTimezone, overdue: left < 0 } });
    }
  }

  if (basis.state === "none" && basis.currentCount > 0) add("basis_unconfirmed", "warning", { count: basis.currentCount });
  if (basis.state === "changed") add("basis_changed", "warning", { data: { added: basis.changes.added, removed: basis.changes.removed } });

  const current = facts.takeoffs.filter((t) => !t.supersededBy);
  const stale = current.filter((t) => t.stale);
  if (stale.length > 0) {
    const planById = new Map(facts.plans.map((p) => [p.id, p]));
    add("stale_takeoffs", "warning", {
      count: stale.length,
      data: {
        sheets: stale.slice(0, MAX_SHEETS).map((t) => {
          const plan = t.planId ? planById.get(t.planId) : undefined;
          return {
            sessionId: t.id,
            sheetCode: plan?.sheetCode ?? null,
            label: plan?.label ?? null,
            fromRevision: plan?.revision ?? null,
            toRevision: t.stale?.newerRevision ?? null,
          };
        }),
      },
    });
  }

  const awaiting = current.reduce((sum, t) => sum + (t.lines?.awaiting ?? 0), 0);
  if (awaiting > 0) add("unreviewed_quantities", "warning", { count: awaiting });

  if (proposal.bidDecision === "pursue" && !estimate && open) add("start_pricing", "info");

  if (estimate?.status === "Draft") {
    const unpriced = facts.items.filter((item) => item.unitRate === 0).length;
    if (unpriced > 0) add("unpriced_lines", "warning", { count: unpriced });
    const total = facts.schedule.reduce((sum, stage) => sum + stage.percent, 0);
    if (facts.items.length > 0 && Math.abs(total - 100) > PERCENT_TOLERANCE) {
      add("payment_schedule", "blocker", { blocks: "issue", data: { total: Math.round(total * 100) / 100 } });
    }
  }

  if (proposal.status === "UnderReview") add("client_changes", "warning", { data: { message: estimate?.responseMessage ?? null } });

  // Compared as text, the way the expiry sweep compares it: a date-only value lapses as its day begins.
  if (proposal.status === "Sent" && proposal.validUntil) {
    const horizon = new Date(now.getTime() + EXPIRING_DAYS * 24 * HOUR).toISOString();
    if (proposal.validUntil < horizon) {
      add("expiring", "warning", { data: { validUntil: proposal.validUntil, expired: proposal.validUntil < now.toISOString() } });
    }
  }

  if (proposal.status === "Accepted" && !proposal.projectId) add("convert", "info");

  // Stable: within one severity the order above is the order shown.
  return items.map((item, index) => ({ item, index })).sort((a, b) => RANK[a.item.severity] - RANK[b.item.severity] || a.index - b.index).map((entry) => entry.item);
}
