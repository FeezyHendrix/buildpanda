import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Copy } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { ConvertPreviewDialog } from "@/components/molecules/convert-preview-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import type { ConvertInclude, Estimate, EstimateStatus, Proposal } from "@/api/proposals";
import { useAbility } from "@/contexts/ability-context";
import { useConvertProposal, useSendEstimate } from "@/hooks/use-proposals";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatActivityTimestamp, formatWholeCurrency } from "@/lib/formatters";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { WorkspaceTabId } from "../workspace/tabs";
import { PaymentSchedulePanel } from "./estimate/payment-schedule";
import { EstimateRevisionDrawer } from "./estimate/revision-drawer";
import { EstimateTermsPanel } from "./estimate/terms";

interface Props {
  proposalId: string;
  proposal: Proposal;
  estimate: Estimate | null;
  onGo(tab: WorkspaceTabId): void;
}

const STATE: Record<EstimateStatus, { label: string; tone: BadgeTone }> = {
  Draft: { label: "Draft, not sent", tone: "neutral" },
  Sent: { label: "With the client", tone: "accent" },
  Accepted: { label: "Accepted by the client", tone: "success" },
  Declined: { label: "Declined by the client", tone: "danger" },
  Superseded: { label: "Replaced by a newer revision", tone: "neutral" },
  Expired: { label: "Expired", tone: "neutral" },
};

const scheduleTotal = (estimate: Estimate) => Math.round(estimate.schedule.reduce((sum, s) => sum + s.percent, 0) * 100) / 100;

function rememberConstructionSuite() {
  try {
    localStorage.setItem("buildpanda:last-suite", "construction");
  } catch {
    // private mode or quota: the suite switch is a convenience, not state
  }
}

/** The client's link, with a copy button that says it worked for a moment. */
function ShareLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <div className="flex items-center gap-3 border border-line bg-grey-50 px-3 py-2">
      <p className="min-w-0 flex-1 truncate text-caption-m text-ink-subtle" title={url}>{url}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => setCopied(true));
        }}
      >
        <Icon key={copied ? "done" : "copy"} className={cn("size-3.5", copied && "animate-pop text-[#008236] motion-reduce:animate-none")} strokeWidth={2} aria-hidden="true" />
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </Button>
    </div>
  );
}

/**
 * Releasing the price to the client and what follows: the revision's state,
 * what still blocks sending it, the client's link and answer, the payment
 * stages and terms they see, and the handover to a project once they accept.
 */
export function ProposalTab({ proposalId, proposal, estimate, onGo }: Props) {
  const ability = useAbility();
  const navigate = useNavigate();
  const canCreate = ability.can("create", "proposals");
  const canSend = ability.can("send", "proposals");
  const canConvert = ability.can("convert", "proposals");
  const canTerms = ability.can("terms", "estimates") || ability.can("update", "proposals");
  const send = useSendEstimate(proposalId);
  const convert = useConvertProposal(proposalId);
  const [confirmSend, setConfirmSend] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [sentUrl, setSentUrl] = useState<string | null>(null);

  if (!estimate) {
    return (
      <EmptyState
        title="Nothing to send yet"
        description="The proposal is built from the priced bill of quantities. Price the bill first, then set the payment stages and terms here."
        action={{ label: "Open the BoQ", onClick: () => onGo("boq") }}
      />
    );
  }

  const isDraft = estimate.status === "Draft";
  const priced = Number(estimate.total) > 0;
  const stages = scheduleTotal(estimate);
  const stagesComplete = Math.abs(stages - 100) < 0.01;
  const blockers = isDraft
    ? [
        !priced ? { text: "The bill has no priced line.", action: "Open the BoQ", go: () => onGo("boq") } : null,
        !stagesComplete ? { text: `Payment stages total ${stages}%. They must total exactly 100%.`, action: null, go: null } : null,
      ].filter((b) => b !== null)
    : [];
  const shareUrl = sentUrl ?? (estimate.shareToken ? `${window.location.origin}/p/${estimate.shareToken}` : null);
  const amount = formatWholeCurrency(estimate.total, proposal.currency);
  const state = STATE[estimate.status];

  function handleConvert(include: ConvertInclude) {
    convert.mutate(include, {
      onSuccess: ({ projectId }) => {
        setConvertOpen(false);
        rememberConstructionSuite();
        navigate(`/project/${projectId}/overview`);
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="release-heading" className="border border-line">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="release-heading" className="text-caption-l font-semibold text-ink">
              {proposal.numberLabel} {estimate.revisionLabel}
            </h2>
            <Badge tone={state.tone} dot>{state.label}</Badge>
            <p className="text-caption-l font-semibold tabular-nums text-ink">{amount}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDraft && canSend ? (
              <Button variant="primary" disabled={blockers.length > 0} onClick={() => setConfirmSend(true)}>
                Send to client
              </Button>
            ) : null}
            {!isDraft && !proposal.projectId && canCreate ? (
              <Button variant="outline" onClick={() => setRevisionOpen(true)}>
                New revision
              </Button>
            ) : null}
            {proposal.status === "Accepted" && !proposal.projectId && canConvert ? (
              <Button variant="primary" loading={convert.isPending} onClick={() => setConvertOpen(true)}>
                Create project
              </Button>
            ) : null}
            {proposal.projectId ? (
              <Link to={`/project/${proposal.projectId}/overview`} onClick={rememberConstructionSuite}>
                <Button variant="outline">Open the project</Button>
              </Link>
            ) : null}
          </div>
        </header>

        <div className="flex flex-col gap-3 border-t border-line px-4 py-3">
          {blockers.length > 0 ? (
            <ul className="flex flex-col gap-1.5" aria-label="What blocks sending">
              {blockers.map((blocker) => (
                <li key={blocker.text} className="flex flex-wrap items-center gap-2 text-caption-l text-ink">
                  <Badge tone="danger">Blocker</Badge>
                  {blocker.text}
                  {blocker.action && blocker.go ? (
                    <button type="button" onClick={blocker.go} className="font-medium text-primary-600 outline-none hover:underline focus-visible:underline">
                      {blocker.action}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {isDraft && blockers.length === 0 ? (
            <p className="text-caption-m text-ink-muted">
              {canSend
                ? "Nothing blocks sending. The client receives a link, and their copy is frozen as a PDF at that moment."
                : "Nothing blocks sending. Someone who can send proposals releases this revision to the client."}
            </p>
          ) : null}
          {shareUrl && !isDraft ? <ShareLink url={shareUrl} /> : null}
          {estimate.acceptedAt ? (
            <p className="text-caption-l text-ink">
              <span className="font-semibold">Accepted by {estimate.acceptedByName ?? "the client"}</span>
              <span className="text-ink-subtle">
                {" "}on {formatActivityTimestamp(estimate.acceptedAt)}
                {estimate.acceptedPdfHash ? `. Document ${estimate.acceptedPdfHash.slice(0, 16)}` : ""}
              </span>
            </p>
          ) : null}
          {estimate.responseMessage && estimate.status !== "Accepted" ? (
            <p className="text-caption-l text-ink-subtle">
              The client wrote: <span className="text-ink">"{estimate.responseMessage}"</span>
            </p>
          ) : null}
          {proposal.status === "Accepted" && !proposal.projectId && !canConvert ? (
            <p className="text-caption-m text-ink-muted">The client has accepted. An owner or admin creates the project from here.</p>
          ) : null}
        </div>
      </section>

      <PaymentSchedulePanel proposalId={proposalId} estimate={estimate} currency={proposal.currency} isDraft={isDraft} canEdit={canTerms} />
      <EstimateTermsPanel proposalId={proposalId} estimate={estimate} validUntil={proposal.validUntil} isDraft={isDraft} canEdit={canTerms} />

      <ConfirmDialog
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title={`Send ${proposal.numberLabel} ${estimate.revisionLabel} to ${proposal.clientName} for ${amount}?`}
        description="The client's copy is frozen as a PDF and they can accept it from their link. To change the price after this, you open a new revision."
        confirmLabel="Send to client"
        cancelLabel="Not yet"
        loading={send.isPending}
        onConfirm={() =>
          send.mutate(estimate.id, {
            onSuccess: (result) => {
              setSentUrl(result.shareUrl);
              setConfirmSend(false);
              toast("Sent. The client's copy is frozen as a PDF.", "success");
            },
            onError: (err) => {
              setConfirmSend(false);
              toast(getApiErrorMessage(err, "The proposal was not sent."), "error");
            },
          })
        }
      />
      <EstimateRevisionDrawer proposalId={proposalId} open={revisionOpen} onOpenChange={setRevisionOpen} />
      {canConvert ? (
        <ConvertPreviewDialog
          proposalId={proposalId}
          open={convertOpen}
          onOpenChange={setConvertOpen}
          submitting={convert.isPending}
          error={convert.error ? getApiErrorMessage(convert.error, "The project was not created. Try again.") : null}
          onConfirm={handleConvert}
        />
      ) : null}
    </div>
  );
}
ProposalTab.displayName = "ProposalTab";
