import { Badge } from "@/components/atoms/badge";
import { EmptyState } from "@/components/molecules/empty-state";
import type { Estimate, Proposal } from "@/api/proposals";
import { useAbility } from "@/contexts/ability-context";
import { useCreateEstimate } from "@/hooks/use-proposals";
import { getApiErrorMessage } from "@/lib/api-error";
import { currencySymbol } from "@/lib/formatters";
import type { WorkspaceTabId } from "../workspace/tabs";
import { EstimateLineItems } from "./estimate/line-items";
import { EstimateTotals } from "./estimate/totals";

interface Props {
  proposalId: string;
  proposal: Proposal;
  estimate: Estimate | null;
  onGo(tab: WorkspaceTabId): void;
}

const REVISION_TONE = { Draft: "neutral", Accepted: "success" } as const;

/**
 * The priced bill of quantities for the open revision: the lines, their
 * rates and the total they make. Sending it to the client is the Proposal
 * tab's job, so pricing and release stay two separate acts.
 */
export function BoqTab({ proposalId, proposal, estimate, onGo }: Props) {
  const ability = useAbility();
  const canCreate = ability.can("create", "proposals");
  const canUpdate = ability.can("update", "proposals");
  const createEstimate = useCreateEstimate(proposalId);

  if (!estimate) {
    // only a decision to pursue opens priced work
    if (proposal.bidDecision !== "pursue") {
      return (
        <EmptyState
          title="Pricing is not open yet"
          description={
            proposal.bidDecision === null
              ? "Record a decision to pursue this estimate first. The bill opens as soon as that decision is made."
              : "This estimate is not being pursued. Change the decision on the Overview to price it."
          }
          action={{ label: "Open the Overview", onClick: () => onGo("overview") }}
        />
      );
    }
    return (
      <div className="flex flex-col items-center gap-3">
        <EmptyState
          title="No bill of quantities yet"
          description={
            canCreate
              ? "Start the bill for this estimate. Bring in measured quantities from a take-off, or enter lines by hand."
              : "Nobody has started the bill for this estimate yet."
          }
          action={canCreate ? { label: "Start the bill", onClick: () => createEstimate.mutate({}), loading: createEstimate.isPending } : undefined}
        />
        {createEstimate.isError ? (
          <p role="alert" className="text-caption-m text-[#C10007]">{getApiErrorMessage(createEstimate.error, "The bill was not started. Try again.")}</p>
        ) : null}
      </div>
    );
  }

  const isDraft = estimate.status === "Draft";
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-caption-l font-semibold text-ink">{estimate.revisionLabel}</h2>
        <Badge tone={REVISION_TONE[estimate.status as keyof typeof REVISION_TONE] ?? "warning"}>{estimate.status}</Badge>
        {!isDraft ? (
          <p className="text-caption-m text-ink-muted">This revision has gone to the client, so its lines are locked. Open a new revision on the Proposal tab to change them.</p>
        ) : null}
      </div>
      <EstimateLineItems proposalId={proposalId} estimate={estimate} isDraft={isDraft} canUpdate={canUpdate} symbol={currencySymbol(proposal.currency)} />
      <EstimateTotals proposalId={proposalId} estimate={estimate} isDraft={isDraft} canUpdate={canUpdate} currency={proposal.currency} />
    </div>
  );
}
BoqTab.displayName = "BoqTab";
