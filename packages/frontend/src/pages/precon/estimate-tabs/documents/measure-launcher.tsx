import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MeasurePlanDialog, type MeasurablePlan } from "@/components/molecules/proposal-plans/measure-plan-dialog";
import type { PreconSession, TakeoffMode, TakeoffScope } from "@/api/precon";
import { useCreatePreconSessionFromPlan, useCreatePreconSessionFromPlanWithMode } from "@/hooks/use-precon";
import { useStartProposalTakeoff } from "@/hooks/use-proposals";
import { getApiErrorMessage } from "@/lib/api-error";
import { PDF_PLAN } from "@/lib/precon-meta";

interface Props {
  proposalId: string;
  /** The drawing a person asked to measure; null keeps the dialog closed. */
  target: MeasurablePlan | null;
  sessions: PreconSession[];
  jobProfile: string | null;
  onClose(): void;
}

/**
 * Starts a take-off from a registered drawing, only when a person asks.
 * The dialog names the drawing and the way of measuring before anything
 * runs; Panda AI reads a PDF and a DWG with different engines.
 */
export function MeasureLauncher({ proposalId, target, sessions, jobProfile, onClose }: Props) {
  const navigate = useNavigate();
  const measurePdf = useCreatePreconSessionFromPlan(proposalId);
  const measureDwg = useStartProposalTakeoff(proposalId);
  const measureByHand = useCreatePreconSessionFromPlanWithMode(proposalId);
  const [error, setError] = useState<string | null>(null);

  async function start(scope: TakeoffScope, mode: TakeoffMode) {
    if (!target) return;
    setError(null);
    try {
      let sessionId: string | null | undefined;
      if (mode === "manual") sessionId = (await measureByHand.mutateAsync({ planId: target.id, scope, mode })).id;
      else if (PDF_PLAN.test(target.fileName)) sessionId = (await measurePdf.mutateAsync({ planId: target.id, scope })).id;
      else sessionId = (await measureDwg.mutateAsync(target.id)).sessionId;
      onClose();
      if (sessionId) navigate(`/measure/takeoff/${sessionId}`);
    } catch (err) {
      setError(getApiErrorMessage(err, mode === "manual" ? "The drawing did not open for measuring." : "The take-off did not start."));
    }
  }

  return (
    <MeasurePlanDialog
      jobProfile={jobProfile}
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null);
          onClose();
        }
      }}
      plans={target ? [target] : []}
      existing={sessions
        .filter((s) => s.supersededBy === null && s.planId === target?.id)
        .map((s) => ({ title: s.title, revision: s.revision, scope: s.scope, takeoffKind: s.takeoffKind }))}
      submitting={measurePdf.isPending || measureDwg.isPending || measureByHand.isPending}
      error={error}
      onConfirm={(scope, mode) => void start(scope, mode)}
    />
  );
}
MeasureLauncher.displayName = "MeasureLauncher";
