import { DrawingsPanel } from "@/components/molecules/proposal-plans/drawings-panel";
import type { MeasurablePlan } from "@/components/molecules/proposal-plans/measure-plan-dialog";
import type { TakeoffMode, TakeoffScope } from "@/api/precon";
import { useCreatePreconSessionFromPlan, useCreatePreconSessionFromPlanWithMode, usePreconSessions } from "@/hooks/use-precon";
import { useAddPlan, useDeletePlan, useProposalPlans, useProposalWorkspace, useStartProposalTakeoff, useUpdatePlan } from "@/hooks/use-proposals";
import { PDF_PLAN } from "@/lib/precon-meta";
import { Link } from "react-router-dom";
import { useTakeoffs } from "@/hooks/use-takeoffs";

interface Props {
  proposalId: string;
}

// The proposal's drawings. The screen is the shared panel; this tab supplies
// the proposal's data and the proposal's ways of starting a take-off.
export function DrawingsTab({ proposalId }: Props) {
  const { data: plans = [], isPending } = useProposalPlans(proposalId);
  const { data: workspace } = useProposalWorkspace(proposalId);
  const { data: sessions = [] } = usePreconSessions(proposalId);
  const addPlan = useAddPlan(proposalId);
  const updatePlan = useUpdatePlan(proposalId);
  const deletePlan = useDeletePlan(proposalId);
  const measurePlan = useCreatePreconSessionFromPlan(proposalId);
  const startDwgTakeoff = useStartProposalTakeoff(proposalId);
  const measureByHand = useCreatePreconSessionFromPlanWithMode(proposalId);
  // the same drawings and measurements live in a take-off folder in Measure
  const folder = (useTakeoffs().data ?? []).find((t) => t.proposalId === proposalId);

  // By hand, PDF and DWG go through the same call. Panda AI reads a PDF and a
  // DWG with different engines.
  async function startTakeoffs(targets: MeasurablePlan[], scope: TakeoffScope, mode: TakeoffMode): Promise<string[]> {
    if (mode === "manual") {
      const started = await Promise.all(targets.map((p) => measureByHand.mutateAsync({ planId: p.id, scope, mode })));
      return started.map((s) => s.id);
    }
    const pdfs = targets.filter((p) => PDF_PLAN.test(p.fileName));
    const dwgs = targets.filter((p) => !PDF_PLAN.test(p.fileName));
    const started = await Promise.all(pdfs.map((p) => measurePlan.mutateAsync({ planId: p.id, scope })));
    const dwgJobs = await Promise.all(dwgs.map((p) => startDwgTakeoff.mutateAsync(p.id)));
    return [...started.map((s) => s.id), ...dwgJobs.flatMap((j) => (j.sessionId ? [j.sessionId] : []))];
  }

  return (
    <>
    {folder ? (
      <p className="mb-3 text-xs text-ink-muted">
        These drawings and what is measured on them are also in Measure, with the documents made from them.{" "}
        <Link to={`/measure/${folder.id}`} className="font-medium text-primary-600 hover:underline">
          Open the take-off
        </Link>
      </p>
    ) : null}
    <DrawingsPanel
      plans={plans}
      loading={isPending}
      sessions={sessions}
      ownerNoun="proposal"
      emptyDescription="No drawing has been added to this proposal."
      uploadNote="Files are private to your team and the client receiving this proposal."
      jobProfile={workspace?.proposal.jobProfile ?? null}
      addPlan={(input) => addPlan.mutateAsync(input)}
      updatePlan={(planId, input) => updatePlan.mutateAsync({ planId, ...input })}
      removePlan={(planId) => deletePlan.mutateAsync(planId)}
      startTakeoffs={startTakeoffs}
      busy={{
        measuring: measurePlan.isPending || startDwgTakeoff.isPending || measureByHand.isPending,
        saving: updatePlan.isPending || addPlan.isPending,
        removing: deletePlan.isPending,
      }}
    />
    </>
  );
}
DrawingsTab.displayName = "DrawingsTab";
