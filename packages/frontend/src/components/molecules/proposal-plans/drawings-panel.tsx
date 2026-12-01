import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import { MeasurePlanDialog, type MeasurablePlan } from "@/components/molecules/proposal-plans/measure-plan-dialog";
import { PlanDetailsDialog, type PlanDetailsMode } from "@/components/molecules/proposal-plans/plan-details-dialog";
import { PlanRow } from "@/components/molecules/proposal-plans/plan-row";
import { PlanUploadCard, type UploadItem } from "@/components/molecules/proposal-plans/plan-upload-card";
import type { AddPlanInput, PlanDiscipline, ProposalPlan, UpdatePlanInput } from "@/api/proposals";
import type { PreconSession, TakeoffMode, TakeoffScope } from "@/api/precon";
import { useUploadFile } from "@/hooks/use-files";
import { getApiErrorMessage } from "@/lib/api-error";
import { MEASURABLE_PLAN } from "@/lib/precon-meta";
import { toast } from "@/lib/toast";

/**
 * The drawings of one owner (a proposal or a take-off folder): upload,
 * revisions, details, removal and starting a take-off. The owner supplies the
 * data and the writes; this panel owns the screen state.
 */
export interface DrawingsPanelProps {
  plans: ProposalPlan[];
  loading: boolean;
  sessions: PreconSession[];
  /** Where the drawing is removed from, in the confirm copy: "proposal" or "take-off". */
  ownerNoun: string;
  /** Shown to a reader who cannot upload and finds no drawings. */
  emptyDescription: string;
  /** One line under the first-drawing prompt, for what is particular to this owner. */
  uploadNote?: string;
  jobProfile?: string | null;
  /** False hides upload and every write: the person may only read. */
  canEdit?: boolean;
  /** Who measures when the dialog opens, and whether it asks the bill-of-quantities scope question. */
  initialMode?: TakeoffMode;
  plainLanguage?: boolean;
  /**
   * The owner already said this work is measured by hand, so Measure opens the
   * sheet with no dialog. Panda AI and measuring again still go through it.
   */
  measureByHand?: boolean;
  addPlan: (input: AddPlanInput) => Promise<ProposalPlan[]>;
  updatePlan: (planId: string, input: UpdatePlanInput) => Promise<unknown>;
  removePlan: (planId: string) => Promise<unknown>;
  /** Starts one take-off per drawing and resolves with the session ids that can be opened. */
  startTakeoffs: (plans: MeasurablePlan[], scope: TakeoffScope, mode: TakeoffMode) => Promise<string[]>;
  busy: { measuring: boolean; saving: boolean; removing: boolean };
}

let uploadSeq = 0;

// Sessions measured on a revision that this plan supersedes (walking the chain).
function staleSessionsFor(plan: ProposalPlan, plans: ProposalPlan[], sessions: PreconSession[]): PreconSession[] {
  const byId = new Map(plans.map((p) => [p.id, p]));
  const stale: PreconSession[] = [];
  let cursor = plan.supersedesPlanId ? byId.get(plan.supersedesPlanId) : undefined;
  while (cursor) {
    stale.push(...sessions.filter((s) => s.planId === cursor!.id));
    cursor = cursor.supersedesPlanId ? byId.get(cursor.supersedesPlanId) : undefined;
  }
  return stale;
}

export function DrawingsPanel({
  plans, loading: plansPending, sessions, ownerNoun, emptyDescription, uploadNote, jobProfile = null, canEdit = true, initialMode, plainLanguage, measureByHand = false,
  addPlan, updatePlan, removePlan, startTakeoffs, busy,
}: DrawingsPanelProps) {
  const navigate = useNavigate();
  const uploadFile = useUploadFile();

  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [measureTargets, setMeasureTargets] = useState<MeasurablePlan[]>([]);
  const [measureError, setMeasureError] = useState<string | null>(null);
  const [dialogMode, setDialogMode] = useState<TakeoffMode | undefined>(initialMode);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ProposalPlan | null>(null);
  const [details, setDetails] = useState<{ plan: ProposalPlan; mode: PlanDetailsMode } | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [showSuperseded, setShowSuperseded] = useState(false);

  const patchUpload = (id: string, patch: Partial<UploadItem>) =>
    setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));

  async function uploadOne(file: File, meta?: { sheetCode: string; revision: string; discipline: PlanDiscipline | null }) {
    const id = `u${++uploadSeq}`;
    setUploads((prev) => [...prev, { id, name: file.name, percent: 0, state: "uploading" }]);
    try {
      const uploaded = await uploadFile.mutateAsync({ file, onProgress: (percent) => patchUpload(id, { percent }) });
      const next = await addPlan({
        fileId: uploaded.id,
        sheetCode: meta?.sheetCode,
        revision: meta?.revision,
        discipline: meta?.discipline ?? undefined,
      });
      patchUpload(id, { state: "done", percent: 100 });
      return next.find((p) => p.fileId === uploaded.id) ?? null;
    } catch (err) {
      patchUpload(id, { state: "error", error: getApiErrorMessage(err, "Upload failed. Try again.") });
      return null;
    }
  }

  // Each file uploads with its own progress row; the ones Panda AI can measure
  // are offered in one dialog once the batch lands.
  async function handleFiles(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (files.length === 0) return;
    const added = (await Promise.all(files.map((f) => uploadOne(f)))).filter((p): p is ProposalPlan => p !== null);
    setUploads((prev) => prev.filter((u) => u.state !== "done"));
    const measurable = added.filter((p) => MEASURABLE_PLAN.test(p.fileName)).map((p) => ({ id: p.id, fileName: p.fileName }));
    // by hand there is nothing to ask: each new row carries its own Measure button
    if (measurable.length > 0 && !measureByHand) openMeasure(measurable);
  }

  function openMeasure(targets: MeasurablePlan[], mode: TakeoffMode | undefined = initialMode) {
    setMeasureError(null);
    setDialogMode(mode);
    setMeasureTargets(targets);
  }

  // The kind of work was chosen when the take-off was made, so a first measure
  // goes straight to the sheet. A drawing that already has a take-off keeps the
  // dialog, because measuring again supersedes a revision and must say so.
  async function measure(plan: ProposalPlan) {
    const target = { id: plan.id, fileName: plan.fileName };
    const measured = sessions.some((s) => s.planId === plan.id && s.supersededBy === null);
    if (!measureByHand || measured) return openMeasure([target]);
    setOpeningId(plan.id);
    try {
      const [sessionId] = await startTakeoffs([target], { kind: "full", elements: [] }, "manual");
      if (sessionId) navigate(`/measure/takeoff/${sessionId}`);
    } catch (err) {
      toast(getApiErrorMessage(err, "Could not open the drawing for measuring."), "error");
    } finally {
      setOpeningId(null);
    }
  }

  // Measuring always opens the take-off: the first session started, with a
  // note about the rest when several drawings went in together.
  async function startMeasuring(scope: TakeoffScope, mode: TakeoffMode) {
    setMeasureError(null);
    const count = measureTargets.length;
    const byHand = mode === "manual";
    try {
      const sessionIds = await startTakeoffs(measureTargets, scope, mode);
      setMeasureTargets([]);
      if (count > 1) {
        toast(byHand ? `${count} take-offs opened. The rest are listed under Take-offs.` : `Panda AI is measuring ${count} drawings. The rest are listed under Take-offs.`, "success");
      }
      if (sessionIds[0]) {
        navigate(`/measure/takeoff/${sessionIds[0]}`);
        return;
      }
      if (!byHand) toast(`Panda AI is measuring ${count} drawing${count === 1 ? "" : "s"}. Progress shows under Take-offs.`, "success");
    } catch (err) {
      setMeasureError(getApiErrorMessage(err, byHand ? "Could not open the drawing for measuring." : "Could not start the take-off."));
    }
  }

  function saveDetails(planId: string, input: UpdatePlanInput) {
    setDetailsError(null);
    updatePlan(planId, input).then(
      () => setDetails(null),
      (err) => setDetailsError(getApiErrorMessage(err, "Could not save the drawing details.")),
    );
  }

  async function uploadRevision(plan: ProposalPlan, file: File, meta: { sheetCode: string; revision: string; discipline: PlanDiscipline | null }) {
    setDetailsError(null);
    // An untagged drawing gets its sheet code now so the two revisions link up.
    if (!plan.sheetCode) await updatePlan(plan.id, { sheetCode: meta.sheetCode });
    const added = await uploadOne(file, meta);
    setUploads((prev) => prev.filter((u) => u.state !== "done"));
    if (!added) {
      setDetailsError("Upload failed. Try again.");
      return;
    }
    setDetails(null);
    toast(`Rev ${meta.revision} uploaded. The previous revision is kept as superseded.`, "success");
    if (MEASURABLE_PLAN.test(added.fileName)) openMeasure([{ id: added.id, fileName: added.fileName }]);
  }

  const current = plans.filter((p) => p.revisionStatus === "current");
  const superseded = plans.filter((p) => p.revisionStatus !== "current");
  // the drawing in force leads; what it replaced sits beneath it
  const visible = showSuperseded ? [...current, ...superseded] : current;

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? <PlanUploadCard uploads={uploads} compact={plans.length > 0} note={uploadNote} onFiles={(files) => void handleFiles(files)} /> : null}

      {plansPending ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : plans.length === 0 ? (
        // with upload rights the drop target above is the empty state; this is for a reader
        canEdit ? null : <EmptyState
          variant="inline"
          title="No drawings yet"
          description={emptyDescription}
        />
      ) : (
        <div className="rounded-none border border-line bg-white">
          <ul className="divide-y divide-line-hair">
            {visible.map((plan) => (
              <PlanRow
                key={plan.id}
                plan={plan}
                plainLanguage={plainLanguage}
                sessions={sessions.filter((s) => s.planId === plan.id)}
                staleSessions={plan.revisionStatus === "current" ? staleSessionsFor(plan, plans, sessions) : []}
                onMeasure={(p) => void measure(p)}
                onMeasureWithAi={measureByHand ? (p) => openMeasure([{ id: p.id, fileName: p.fileName }], "ai") : undefined}
                measuring={openingId === plan.id}
                onDetails={(p) => {
                  setDetailsError(null);
                  setDetails({ plan: p, mode: "details" });
                }}
                onNewRevision={(p) => {
                  setDetailsError(null);
                  setDetails({ plan: p, mode: "revision" });
                }}
                onRemove={setRemoveTarget}
                readOnly={!canEdit}
              />
            ))}
          </ul>
          {superseded.length > 0 ? (
            <button
              type="button"
              className="w-full border-t border-line-hair px-4 py-2 text-left text-caption-m font-medium text-ink-muted hover:bg-grey-50"
              onClick={() => setShowSuperseded((v) => !v)}
            >
              {showSuperseded ? "Hide" : "Show"} {superseded.length} superseded revision{superseded.length === 1 ? "" : "s"}
            </button>
          ) : null}
        </div>
      )}

      <MeasurePlanDialog
        // remount so the dialog opens on the mode that was asked for
        key={dialogMode ?? "default"}
        jobProfile={jobProfile}
        initialMode={dialogMode}
        plainLanguage={plainLanguage}
        open={measureTargets.length > 0}
        onOpenChange={(open) => {
          if (!open) setMeasureTargets([]);
        }}
        plans={measureTargets}
        existing={sessions
          .filter((s) => s.supersededBy === null && measureTargets.some((p) => p.id === s.planId))
          .map((s) => ({ title: s.title, revision: s.revision, scope: s.scope, takeoffKind: s.takeoffKind }))}
        submitting={busy.measuring}
        error={measureError}
        onConfirm={(scope, mode) => void startMeasuring(scope, mode)}
      />

      <PlanDetailsDialog
        open={details !== null}
        onOpenChange={(open) => {
          if (!open) setDetails(null);
        }}
        mode={details?.mode ?? "details"}
        plan={details?.plan ?? null}
        submitting={busy.saving || uploadFile.isPending}
        error={detailsError}
        onSaveDetails={saveDetails}
        onUploadRevision={(plan, file, meta) => void uploadRevision(plan, file, meta)}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        variant="danger"
        title="Remove this drawing?"
        description={
          removeTarget
            ? `${removeTarget.fileName} will be removed from the ${ownerNoun}. Take-offs already measured from it are kept.`
            : undefined
        }
        confirmLabel="Remove"
        loading={busy.removing}
        onConfirm={() => {
          if (!removeTarget) return;
          removePlan(removeTarget.id).then(
            () => setRemoveTarget(null),
            (err) => toast(getApiErrorMessage(err, "Could not remove the drawing."), "error"),
          );
        }}
      />
    </div>
  );
}
DrawingsPanel.displayName = "DrawingsPanel";
