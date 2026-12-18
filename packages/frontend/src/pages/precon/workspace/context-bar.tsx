import { Link } from "react-router-dom";
import { CalendarClock, ChevronLeft } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import type { Estimate, Proposal } from "@/api/proposals";
import { formatWholeCurrency } from "@/lib/formatters";
import { dueState, estimateStage } from "@/lib/tender-meta";
import { cn } from "@/lib/utils";

const DUE_TONE = { calm: "text-ink-muted", soon: "text-[#BB4D00]", overdue: "text-[#C10007]" } as const;
const OPEN = new Set(["New", "Preparing", "Revising", "UnderReview"]);

/**
 * The one row that says which estimate this is and where it stands: the way
 * back, the number and job, the stage, the deadline and the price. It stays
 * the same on every tab, so a person never loses their place.
 */
export function EstimateContextBar({ proposal, estimate }: { proposal: Proposal; estimate: Estimate | null }) {
  const stage = estimateStage(proposal);
  const due = proposal.dueAt ? dueState(proposal.dueAt, proposal.dueTimezone) : null;
  const dueMatters = OPEN.has(proposal.status) && proposal.bidDecision !== "hold" && proposal.bidDecision !== "decline";

  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-6 py-2">
      <Link
        to="/precon/estimates"
        className="-ml-1.5 flex shrink-0 items-center gap-0.5 py-1 pl-0.5 pr-1.5 text-caption-m font-medium text-ink-muted outline-none transition-colors hover:text-ink focus-visible:bg-grey-50 focus-visible:text-ink"
      >
        <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Estimates
      </Link>
      {/* below the md width the job takes its own full line, so a long title is never squeezed out by the facts beside it */}
      <div className="order-last flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1 md:order-none md:flex-1 md:basis-0 md:flex-nowrap">
        <span className="shrink-0 text-caption-m tabular-nums text-ink-muted">{proposal.numberLabel}</span>
        <h1 className="min-w-0 text-body-l font-semibold text-ink md:truncate" title={proposal.title}>{proposal.title}</h1>
        <Badge tone={stage.tone} dot className="shrink-0 whitespace-nowrap">{stage.label}</Badge>
      </div>
      <dl className="ml-auto flex shrink-0 items-center gap-5">
        {due ? (
          <div className="hidden items-center gap-1.5 md:flex">
            <dt className="sr-only">Price due</dt>
            <dd className="flex items-center gap-1.5 text-caption-m">
              <CalendarClock className={cn("size-4", dueMatters ? DUE_TONE[due.tone] : "text-ink-muted")} strokeWidth={1.5} aria-hidden="true" />
              <span className="tabular-nums text-ink-subtle">Due {due.label}</span>
              {dueMatters ? <span className={cn("font-medium", DUE_TONE[due.tone])}>({due.relative})</span> : null}
            </dd>
          </div>
        ) : null}
        {estimate ? (
          <div className="flex items-baseline gap-2">
            <dt className="text-caption-m text-ink-muted">
              {estimate.revisionLabel}
              <span className="sr-only">, client price</span>
            </dt>
            {Number(estimate.total) > 0 ? (
              <dd className="text-caption-l font-semibold tabular-nums text-ink">{formatWholeCurrency(estimate.total, proposal.currency)}</dd>
            ) : (
              <dd className="text-caption-m text-ink-muted">Not priced</dd>
            )}
          </div>
        ) : null}
      </dl>
    </div>
  );
}
EstimateContextBar.displayName = "EstimateContextBar";
