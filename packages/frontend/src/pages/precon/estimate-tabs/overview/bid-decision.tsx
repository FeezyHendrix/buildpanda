import { useId, useState, type KeyboardEvent } from "react";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import type { Proposal } from "@/api/proposals";
import { BID_DECISIONS, type BidDecision } from "@/api/tenders";
import { useAbility } from "@/contexts/ability-context";
import { useBidDecision } from "@/hooks/use-tender";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatShortDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const OPTION: Record<BidDecision, { label: string; decided: string; tone: BadgeTone; hint: string }> = {
  pursue: { label: "Pursue", decided: "Pursuing", tone: "success", hint: "Opens the estimate for pricing." },
  hold: { label: "Hold", decided: "On hold", tone: "neutral", hint: "Keeps the estimate, with a date to look again." },
  decline: { label: "Decline", decided: "Declined", tone: "neutral", hint: "Closes the estimate. It stays on record and can be reopened." },
};

// Once the client holds an offer, withdrawing it is a different act from a bid decision.
const WITH_CLIENT = new Set(["Sent", "Accepted", "Converted"]);

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function commitLabel(choice: BidDecision, reviewOn: string): string {
  if (choice === "pursue") return "Pursue this estimate";
  if (choice === "decline") return "Decline this estimate";
  return reviewOn ? `Hold until ${formatShortDate(reviewOn)}` : "Put on hold";
}

function DecisionForm({ proposal, onDone }: { proposal: Proposal; onDone(): void }) {
  const decide = useBidDecision(proposal.id);
  const groupId = useId();
  const [choice, setChoice] = useState<BidDecision | null>(proposal.bidDecision);
  const [reason, setReason] = useState(proposal.bidDecisionReason ?? "");
  const [reviewOn, setReviewOn] = useState(proposal.bidReviewOn ?? "");

  const index = choice ? BID_DECISIONS.indexOf(choice) : -1;
  const needsReason = choice === "hold" || choice === "decline";
  const ready = choice !== null && (!needsReason || reason.trim().length > 0) && (choice !== "hold" || reviewOn >= today());

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = BID_DECISIONS[(Math.max(index, 0) + step + BID_DECISIONS.length) % BID_DECISIONS.length]!;
    setChoice(next);
    document.getElementById(`${groupId}-${next}`)?.focus();
  }

  function submit() {
    if (!choice || !ready) return;
    decide.mutate(
      { decision: choice, reason: reason.trim() || undefined, reviewOn: choice === "hold" ? reviewOn : undefined },
      { onSuccess: onDone },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Bid decision" onKeyDown={onKeyDown} className="relative grid grid-cols-3 border border-line bg-grey-50 p-0.5">
        {/* one thumb slides to the chosen option, so the choice reads as a move and not a redraw */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.12)]",
            "transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            index < 0 && "opacity-0",
          )}
          style={{ transform: `translateX(${Math.max(index, 0) * 100}%)` }}
        />
        {BID_DECISIONS.map((value) => (
          <button
            key={value}
            id={`${groupId}-${value}`}
            type="button"
            role="radio"
            aria-checked={choice === value}
            tabIndex={choice === value || (choice === null && value === "pursue") ? 0 : -1}
            onClick={() => setChoice(value)}
            className={cn(
              "relative z-10 h-8 text-caption-m font-semibold outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-500/40",
              choice === value ? "text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            {OPTION[value].label}
          </button>
        ))}
      </div>

      {/* the fields open under the choice instead of jumping into place */}
      <div className={cn("grid transition-[grid-template-rows] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", choice ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
          {choice ? (
            <>
              <p className="text-caption-m text-ink-muted">{OPTION[choice].hint}</p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${groupId}-reason`}>{needsReason ? "Reason" : "Reason (optional)"}</Label>
                <textarea
                  id={`${groupId}-reason`}
                  rows={2}
                  value={reason}
                  maxLength={1000}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={choice === "decline" ? "For example: programme clashes with Palm Court" : choice === "hold" ? "For example: waiting for the structural drawings" : "For example: repeat client, good fit for the team"}
                  className={cn(INPUT_CLASS, "h-auto min-h-16 resize-none py-2")}
                />
              </div>
              {choice === "hold" ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${groupId}-review`}>Look again on</Label>
                  <input
                    id={`${groupId}-review`}
                    type="date"
                    min={today()}
                    value={reviewOn}
                    onChange={(event) => setReviewOn(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}
              {decide.isError ? (
                <p role="alert" className="text-caption-m text-[#C10007]">{getApiErrorMessage(decide.error, "The decision was not saved. Try again.")}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={choice === "pursue" ? "primary" : "outline"} disabled={!ready} loading={decide.isPending} onClick={submit}>
                  {commitLabel(choice, reviewOn)}
                </Button>
                {proposal.bidDecision ? (
                  <Button size="sm" variant="ghost" onClick={onDone} disabled={decide.isPending}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The decision to pursue, hold or decline an enquiry, with who made it, when
 * and why. Only a decision to pursue opens the estimate for pricing.
 */
export function BidDecisionPanel({ proposal }: { proposal: Proposal }) {
  const canDecide = useAbility().can("create", "proposals");
  const [changing, setChanging] = useState(false);
  const closed = WITH_CLIENT.has(proposal.status);
  const decided = proposal.bidDecision;

  return (
    <section id="bid-decision" aria-labelledby="decision-heading" tabIndex={-1} className="scroll-mt-32 border border-line p-4 outline-none focus-visible:border-primary-500">
      <h2 id="decision-heading" className="text-caption-l font-semibold text-ink">Decision</h2>
      <div className="mt-3">
        {decided && !changing ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={OPTION[decided].tone} dot>{OPTION[decided].decided}</Badge>
              <p className="text-caption-m text-ink-muted">
                {proposal.bidDecidedByName ? `By ${proposal.bidDecidedByName}` : "Recorded"}
                {proposal.bidDecidedAt ? ` on ${formatShortDate(proposal.bidDecidedAt)}` : ""}
              </p>
            </div>
            {proposal.bidDecisionReason ? <p className="text-caption-l text-ink-subtle">{proposal.bidDecisionReason}</p> : null}
            {decided === "hold" && proposal.bidReviewOn ? (
              <p className="text-caption-m text-ink-muted">Look again on {formatShortDate(proposal.bidReviewOn)}.</p>
            ) : null}
            {closed ? (
              <p className="text-caption-m text-ink-muted">The estimate is with the client, so the decision is closed.</p>
            ) : canDecide ? (
              <div>
                <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setChanging(true)}>
                  Change decision
                </Button>
              </div>
            ) : null}
          </div>
        ) : canDecide && !closed ? (
          <DecisionForm proposal={proposal} onDone={() => setChanging(false)} />
        ) : (
          <p className="text-caption-m text-ink-muted">
            No decision is recorded yet. Someone who can open estimates decides whether to pursue this one.
          </p>
        )}
      </div>
    </section>
  );
}
BidDecisionPanel.displayName = "BidDecisionPanel";
