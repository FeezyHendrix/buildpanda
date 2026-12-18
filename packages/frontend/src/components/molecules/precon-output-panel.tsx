import { useMeasureProfile } from "@/lib/measure-profile";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { PreconApplyDialog } from "@/components/molecules/precon-apply-dialog";
import { preconApi, preconManualApi, type PreconSnapshot, type PreconSummarySettings } from "@/api/precon";
import { useApplyPreconToProposal, useUpdatePreconSettings } from "@/hooks/use-precon";
import { useAbility } from "@/contexts/ability-context";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { INPUT_SM_CLASS } from "@/components/atoms/input";
import { cn } from "@/lib/utils";
import { MeasuredTable, ResultsLayout } from "@/components/molecules/precon-session/plain-results";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const squareMetres = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const slugify = (value: string) => value.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "takeoff";

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const SETTING_FIELDS: { key: keyof PreconSummarySettings; label: string }[] = [
  { key: "prelimsPct", label: "Preliminaries %" },
  { key: "contingencyPct", label: "Contingency %" },
  { key: "vatPct", label: "VAT %" },
];

interface OutputProps {
  snapshot: PreconSnapshot;
}

function BidSummaryCard({ snapshot }: { snapshot: PreconSnapshot }) {
  const { summary, settings, progress } = snapshot;
  const updateSettings = useUpdatePreconSettings(snapshot.session.id);
  const [drafts, setDrafts] = useState<Partial<Record<keyof PreconSummarySettings, string>>>({});
  const complete = progress.total > 0 ? Math.round((progress.verified / progress.total) * 100) : 0;

  const commit = (key: keyof PreconSummarySettings) => {
    const raw = drafts[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0 && value <= 100 && value !== settings[key]) {
      updateSettings.mutate({ [key]: value });
    }
    setDrafts((d) => ({ ...d, [key]: undefined }));
  };

  const lines: { label: string; value: number; strong?: boolean }[] = [
    { label: "Measured works", value: summary.measuredTotal },
    { label: `Preliminaries (${settings.prelimsPct}%)`, value: summary.prelims },
    { label: "Construction sum", value: summary.constructionSum },
    { label: `Contingency (${settings.contingencyPct}%)`, value: summary.contingency },
    { label: "Sub-total", value: summary.subTotal },
    ...(settings.vatPct > 0 ? [{ label: `VAT (${settings.vatPct}%)`, value: summary.vat }] : []),
    { label: "Grand total", value: summary.grandTotal, strong: true },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-caption-l font-semibold text-ink">Bid summary</h2>
        <p className="text-caption-m text-ink-muted">
          {progress.verified} of {progress.total} items verified ({complete}%). Figures below are recorded draft amounts —
          BuildPanda logs them; no money moves here.
        </p>
      </div>
      <dl className="space-y-1.5 text-caption-l">
        {lines.map((line) => (
          <div key={line.label} className="flex justify-between">
            <dt className={line.strong ? "font-semibold text-ink" : "text-ink-muted"}>{line.label}</dt>
            <dd className={line.strong ? "text-lg font-medium text-ink" : "tabular-nums text-black-500"}>
              {naira.format(line.value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-3 gap-2 border-t border-line-hair pt-3">
        {SETTING_FIELDS.map(({ key, label }) => (
          <label key={key} className="text-caption-m text-ink-muted">
            {label}
            <input
              className={cn(INPUT_SM_CLASS, "mt-0.5")}
              inputMode="decimal"
              value={drafts[key] ?? settings[key]}
              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
              onBlur={() => commit(key)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
BidSummaryCard.displayName = "BidSummaryCard";

function AreasSummaryCard({ snapshot }: { snapshot: PreconSnapshot }) {
  const { progress } = snapshot;
  const spaces = snapshot.rows.filter((r) => r.rowType === "item" && r.status !== "rejected");
  const totalM2 = spaces.reduce((sum, r) => sum + (r.unit === "m2" ? (r.qty ?? 0) : 0), 0);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-caption-l font-semibold text-ink">Measured areas</h2>
        <p className="text-caption-m text-ink-muted">
          {progress.verified} of {progress.total} spaces verified. Nothing is priced — this sheet lists floor areas only.
        </p>
      </div>
      <dl className="space-y-1.5 text-caption-l">
        <div className="flex justify-between">
          <dt className="text-ink-muted">Spaces identified</dt>
          <dd className="tabular-nums text-black-500">{spaces.length}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="font-semibold text-ink">Total floor area</dt>
          <dd className="text-lg font-medium text-ink">{squareMetres.format(totalM2)} m²</dd>
        </div>
      </dl>
    </div>
  );
}
AreasSummaryCard.displayName = "AreasSummaryCard";

export function PreconOutputPanel({ snapshot }: OutputProps) {
  const navigate = useNavigate();
  const { session, progress } = snapshot;
  const canApply = useAbility().can("apply", "takeoffs");
  const applyToProposal = useApplyPreconToProposal(session.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const areas = session.scope.kind === "areas";
  const { plain } = useMeasureProfile();
  const manual = session.takeoffKind === "manual";
  const linked = Boolean(session.proposalId);
  const applyLabel = linked ? "Bring into the estimate" : "Open an estimate from this take-off";

  // The CSV comes through the axios client (credentials, 401 handling), then
  // is handed to the browser as a file — the same path the programme XML takes.
  async function downloadCsv() {
    setExportingCsv(true);
    try {
      saveBlob(await preconManualApi.exportCsv(session.id), `${slugify(session.title)}-takeoff.csv`);
    } catch (error) {
      toast(getApiErrorMessage(error, "Could not export the CSV."), "error");
    } finally {
      setExportingCsv(false);
    }
  }

  const apply = () =>
    applyToProposal.mutate(undefined, {
      onSuccess: (result) => {
        setConfirmOpen(false);
        toast(`Proposal created with ${result.itemCount} line${result.itemCount === 1 ? "" : "s"} as its first take-off.`, "success");
        navigate(`/precon/estimates/${result.proposalId}/takeoff`);
      },
      onError: (error) => {
        setConfirmOpen(false);
        toast(getApiErrorMessage(error, "The lines were not brought into the estimate."), "error");
      },
    });

  const unverified = progress.total - progress.verified;
  const measuredCount = snapshot.rows.filter((r) => (r.rowType === "item" || r.rowType === "provisional_sum") && r.status !== "rejected").length;

  return (
    <>
      <ResultsLayout
        summary={areas ? <AreasSummaryCard snapshot={snapshot} /> : plain ? <MeasuredTable snapshot={snapshot} /> : <BidSummaryCard snapshot={snapshot} />}
        takeoffId={session.takeoffId ?? null}
        measured={measuredCount}
        plain={plain}
        files={
          <>
            <Button size="sm" variant="secondary" onClick={() => window.open(preconApi.exportUrl(session.id), "_blank")}>
              <Download className="mr-1.5 size-3.5" aria-hidden="true" />
              {areas ? "Areas (Excel)" : plain ? "Excel" : "Excel workbook"}
            </Button>
            <Button size="sm" variant="secondary" loading={exportingCsv} onClick={() => void downloadCsv()}>
              <Download className="mr-1.5 size-3.5" aria-hidden="true" />
              CSV
            </Button>
          </>
        }
        filesNote={
          areas || plain
            ? null
            : "The workbook holds live formulas, not pasted figures: change a rate there and the bill adds itself up again. A Measurements sheet lists every line's sheet, tool, gross and basis."
        }
        proposalTitle="Estimate"
        proposalNote={
          linked
            ? "Bring the reviewed lines into the estimate's bill of quantities. You see every change first."
            : plain
              ? "Optional. An estimate takes these measurements into a priced offer in Preconstruction."
              : "Optional. An estimate prices this bill in Preconstruction."
        }
        proposal={
          <>
            {canApply ? (
              <Button size="sm" variant="secondary" onClick={() => (linked ? setApplyOpen(true) : setConfirmOpen(true))}>
                {applyLabel}
              </Button>
            ) : (
              <p className="text-caption-m text-ink-muted" data-no-apply-permission>
                {linked ? "Bringing lines into the estimate" : "Opening an estimate from this take-off"} needs the take-off apply permission.
              </p>
            )}
            {!plain && unverified > 0 ? (
              <p className="mt-2 text-caption-m text-warning-500">
                {unverified} line{unverified === 1 ? "" : "s"} still unverified. Unreviewed AI lines are applied as drafted.
              </p>
            ) : null}
          </>
        }
        footnote={
          plain
            ? "Every measurement keeps the shape it was drawn from and the name of the person who drew it."
            : `${manual ? "Measured by hand. Every line carries the name of the person who drew it" : "Measured by Panda AI. Verified lines carry the reviewer's name"} in the audit trail. A quantity surveyor must review before the bill is used contractually.`
        }
      />
      {session.proposalId ? (
        <PreconApplyDialog open={applyOpen} onOpenChange={setApplyOpen} sessionId={session.id} proposalId={session.proposalId} />
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Open an estimate from this take-off?"
        description="A new estimate is opened and this take-off is linked to it. Bring the lines into its bill of quantities from there."
        confirmLabel="Open estimate"
        loading={applyToProposal.isPending}
        onConfirm={apply}
      />
    </>
  );
}
PreconOutputPanel.displayName = "PreconOutputPanel";
