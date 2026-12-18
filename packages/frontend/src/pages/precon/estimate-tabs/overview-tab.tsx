import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { SaveTemplateDialog } from "@/components/molecules/save-template-dialog";
import type { AttentionItem } from "@/api/tenders";
import { useAbility } from "@/contexts/ability-context";
import { useProposalWorkspace } from "@/hooks/use-proposals";
import type { WorkspaceTabId } from "../workspace/tabs";
import type { AttentionCopy } from "./overview/attention-copy";
import { AttentionQueue } from "./overview/attention-queue";
import { BidDecisionPanel } from "./overview/bid-decision";
import { OverviewHistory } from "./overview/history";
import { TenderBasis } from "./overview/tender-basis";

interface Props {
  proposalId: string;
  attention: AttentionItem[];
  onGo(tab: WorkspaceTabId): void;
}

/** Bring a part of this page into view and put focus on it, so a keyboard user lands there too. */
function reveal(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
  target.focus({ preventScroll: true });
}

/**
 * Where an estimate stands and what it needs next. The queue leads, because
 * the first question on opening an estimate is "what do I need to decide?".
 * The decision and the basis sit beside it; the history is underneath.
 */
export function OverviewTab({ proposalId, attention, onGo }: Props) {
  const { data } = useProposalWorkspace(proposalId);
  const ability = useAbility();
  const [templateOpen, setTemplateOpen] = useState(false);
  if (!data) return null;
  const { proposal, estimate } = data;
  // Only an estimate with a priced revision has anything worth keeping as a template.
  const canSaveTemplate = Boolean(estimate) && ability.can("update", "proposals");

  function act(copy: AttentionCopy) {
    if (copy.tab !== "overview") onGo(copy.tab);
    else reveal(copy.focus === "basis" ? "tender-basis" : "bid-decision");
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <AttentionQueue items={attention} onAct={act} />
        {proposal.brief ? (
          <section className="max-w-3xl">
            <h2 className="text-caption-l font-semibold text-ink">
              Scope of works <span className="font-normal text-ink-muted">(the client sees this)</span>
            </h2>
            <p className="mt-1 whitespace-pre-line text-caption-l text-ink-subtle">{proposal.brief}</p>
          </section>
        ) : null}
        <OverviewHistory proposalId={proposalId} />
      </div>
      <aside aria-label="Decision and basis" className="flex flex-col gap-4">
        <BidDecisionPanel proposal={proposal} />
        <TenderBasis proposal={proposal} />
        {canSaveTemplate ? (
          <div>
            <Button variant="ghost" size="sm" className="-ml-3" onClick={() => setTemplateOpen(true)}>
              Save as template
            </Button>
            <SaveTemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} proposalId={proposalId} suggestedName={proposal.title} />
          </div>
        ) : null}
      </aside>
    </div>
  );
}
OverviewTab.displayName = "OverviewTab";
