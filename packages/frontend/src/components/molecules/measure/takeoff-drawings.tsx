import { DrawingsPanel } from "@/components/molecules/proposal-plans/drawings-panel";
import type { MeasurablePlan } from "@/components/molecules/proposal-plans/measure-plan-dialog";
import { preconManualApi, type TakeoffMode, type TakeoffScope } from "@/api/precon";
import type { TakeoffFolder } from "@/api/takeoffs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { preconKeys, takeoffKeys } from "@/hooks/query-keys";
import { useTakeoffAccess, useTakeoffDrawingWrites } from "@/hooks/use-takeoffs";

interface Props {
  folder: TakeoffFolder;
  loading: boolean;
}

// The folder's drawings on the shared panel: same upload, revisions and
// measure dialog as a proposal, with the take-off as the owner.
export function TakeoffDrawings({ folder, loading }: Props) {
  const qc = useQueryClient();
  const { canMeasure } = useTakeoffAccess();
  const takeoffId = folder.takeoff.id;
  // a designer or a tradesperson draws what they need; a surveyor starts from the engine's bill
  const plain = folder.takeoff.audience !== "surveyor";
  const { add, update, remove } = useTakeoffDrawingWrites(takeoffId);

  // by hand or by Panda AI, one session per drawing through the same call
  const start = useMutation({
    mutationFn: async ({ plans, scope, mode }: { plans: MeasurablePlan[]; scope: TakeoffScope; mode: TakeoffMode }) => {
      if (!canMeasure) throw new Error("You do not have permission to measure take-offs.");
      const started = await Promise.all(plans.map((p) => preconManualApi.createSessionFromTakeoffPlan(takeoffId, p.id, scope, mode)));
      return started.map((s) => s.id);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: takeoffKeys.all });
      void qc.invalidateQueries({ queryKey: preconKeys.sessions() });
    },
  });

  return (
    <DrawingsPanel
      plans={folder.drawings}
      loading={loading}
      sessions={folder.sessions}
      ownerNoun="take-off"
      emptyDescription={canMeasure ? "Drop the first drawing above: a PDF, a DWG or a picture of a plan." : "No drawing has been added to this take-off."}
      canEdit={canMeasure}
      initialMode={plain ? "manual" : "ai"}
      plainLanguage={plain}
      addPlan={(input) => add.mutateAsync(input)}
      updatePlan={(planId, input) => update.mutateAsync({ planId, ...input })}
      removePlan={(planId) => remove.mutateAsync(planId)}
      startTakeoffs={(plans, scope, mode) => start.mutateAsync({ plans, scope, mode })}
      busy={{ measuring: start.isPending, saving: add.isPending || update.isPending, removing: remove.isPending }}
    />
  );
}
TakeoffDrawings.displayName = "TakeoffDrawings";
