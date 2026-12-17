import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/atoms/button";
import { ConvertPreviewDialog } from "@/components/molecules/convert-preview-dialog";
import { useConvertProposal, useProposalWorkspace } from "@/hooks/use-proposals";
import { useAbility } from "@/contexts/ability-context";
import type { ConvertInclude } from "@/api/proposals";
import { getApiErrorMessage } from "@/lib/api-error";
import { SaveTemplateDialog } from "@/components/molecules/save-template-dialog";
import { formatShortDate } from "@/lib/formatters";
import { OverviewHistory } from "./overview-history";

interface Props {
  proposalId: string;
}

const LAST_SUITE_KEY = "buildpanda:last-suite";

function rememberConstructionSuite() {
  try {
    localStorage.setItem(LAST_SUITE_KEY, "construction");
  } catch {
    // private mode or quota: the suite switch is a convenience, not state
  }
}

// One page to read the proposal: the facts the header does not already show,
// the brief when there is one, and one history of what the client did and what
// the team wrote. Drawings, take-offs and the estimate each have their own tab.
export function OverviewTab({ proposalId }: Props) {
  const { data } = useProposalWorkspace(proposalId);
  const convert = useConvertProposal(proposalId);
  const navigate = useNavigate();
  const ability = useAbility();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  if (!data) return null;
  const { proposal, estimate } = data;
  const canConvert = ability.can("convert", "proposals");
  // Only a proposal with an estimate has anything worth keeping as a template.
  const canSaveTemplate = Boolean(estimate) && ability.can("update", "proposals");
  // The client and the number are in the page header; they are not repeated here.
  const facts = [
    { label: "Email", value: proposal.clientEmail },
    { label: "Phone", value: proposal.clientPhone },
    { label: "Location", value: proposal.location },
    { label: "Currency", value: proposal.currency },
    { label: "Valid until", value: proposal.validUntil ? formatShortDate(proposal.validUntil) : null },
    { label: "Created", value: formatShortDate(proposal.createdAt) },
  ].filter((fact) => fact.value);

  function handleConvert(include: ConvertInclude) {
    convert.mutate(include, {
      onSuccess: ({ projectId }) => {
        setConfirmOpen(false);
        rememberConstructionSuite();
        navigate(`/project/${projectId}/overview`);
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {proposal.projectId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-white px-4 py-3">
          <div>
            <h3 className="text-caption-l font-semibold text-ink">Project created</h3>
            <p className="mt-0.5 text-caption-m text-ink-muted">This proposal has been converted to a construction project.</p>
          </div>
          <Link to={`/project/${proposal.projectId}/overview`} onClick={rememberConstructionSuite}>
            <Button variant="secondary" size="sm">
              Go to project
            </Button>
          </Link>
        </div>
      ) : proposal.status === "Accepted" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-primary-500/20 bg-primary-500/5 px-4 py-3">
          <div>
            <h3 className="text-caption-l font-semibold text-ink">Ready to build</h3>
            <p className="mt-0.5 text-caption-m text-ink-muted">
              {canConvert
                ? "The client has accepted. Convert it into a construction project to start tracking phases, milestones and finances."
                : "The client has accepted. An owner or admin can convert it into a construction project."}
            </p>
          </div>
          {canConvert ? (
            <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)} loading={convert.isPending}>
              Convert to project
            </Button>
          ) : null}
        </div>
      ) : null}
      {canConvert ? (
        <ConvertPreviewDialog
          proposalId={proposalId}
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          submitting={convert.isPending}
          error={convert.error ? getApiErrorMessage(convert.error, "Conversion failed. Please try again.") : null}
          onConfirm={handleConvert}
        />
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-caption-m text-ink-muted">{fact.label}</dt>
              <dd className="text-caption-l font-medium text-ink">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {canSaveTemplate ? (
          <Button variant="secondary" size="sm" onClick={() => setTemplateOpen(true)}>
            Save as template
          </Button>
        ) : null}
      </div>
      {canSaveTemplate ? (
        <SaveTemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} proposalId={proposalId} suggestedName={proposal.title} />
      ) : null}

      {proposal.brief ? (
        <section className="max-w-3xl">
          <h2 className="text-caption-l font-semibold text-ink">Scope of works <span className="font-normal text-ink-muted">(the client sees this)</span></h2>
          <p className="mt-1 whitespace-pre-line text-caption-l text-ink-subtle">{proposal.brief}</p>
        </section>
      ) : null}

      <OverviewHistory proposalId={proposalId} />
    </div>
  );
}
OverviewTab.displayName = "OverviewTab";
