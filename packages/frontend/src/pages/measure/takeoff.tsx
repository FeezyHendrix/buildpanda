import { useState } from "react";
import { ChevronLeft, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { Spinner } from "@/components/atoms/spinner";
import { SimpleDropdown } from "@/components/molecules/simple-dropdown";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import { LinkProposalDialog } from "@/components/molecules/measure/link-proposal-dialog";
import { TakeoffDrawings } from "@/components/molecules/measure/takeoff-drawings";
import { TakeoffDocuments } from "@/components/molecules/measure/takeoff-documents";
import type { LengthUnit } from "@/api/takeoffs";
import { useDeleteTakeoff, useTakeoffAccess, useTakeoffFolder, useUnlinkTakeoffProposal, useUpdateTakeoff } from "@/hooks/use-takeoffs";
import { getApiErrorMessage } from "@/lib/api-error";
import { TAKEOFF_AUDIENCE_META, TAKEOFF_AUDIENCE_ORDER } from "@/lib/takeoff-meta";
import { toast } from "@/lib/toast";

const UNIT_TABS: readonly { value: LengthUnit; label: string }[] = [
  { value: "mm", label: "mm" },
  { value: "m", label: "m" },
];

const AUDIENCE_OPTIONS = TAKEOFF_AUDIENCE_ORDER.map((value) => ({ value, label: TAKEOFF_AUDIENCE_META[value].label }));

function SectionHeading({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {note ? <p className="text-caption-l text-ink-muted">{note}</p> : null}
    </div>
  );
}

// One take-off: what went in (drawings and their revisions) and what was
// measured on them. Documents made from the measurements join this page later.
export default function TakeoffFolderPage() {
  const { takeoffId = "" } = useParams<{ takeoffId: string }>();
  const { canMeasure, canLink, canDelete } = useTakeoffAccess();
  const navigate = useNavigate();
  const remove = useDeleteTakeoff(takeoffId);
  const [deleting, setDeleting] = useState(false);
  const { data: folder, isPending, isError } = useTakeoffFolder(takeoffId);
  const update = useUpdateTakeoff(takeoffId);
  const unlink = useUnlinkTakeoffProposal(takeoffId);
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="md" />
      </div>
    );
  }
  if (isError || !folder) {
    return (
      <div className="p-6">
        <EmptyState title="Take-off not found" description="It may have been removed, or it belongs to another organization." />
      </div>
    );
  }

  const { takeoff, drawings, sessions } = folder;
  const current = drawings.filter((d) => d.revisionStatus === "current").length;
  const live = sessions.filter((s) => s.supersededBy === null);
  const measured = live.reduce((sum, s) => sum + (s.lines?.total ?? 0), 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-6">
      <header className="flex flex-col gap-3">
        <Link to="/measure" className="inline-flex w-fit items-center gap-1 text-caption-m font-medium text-primary-600 hover:underline">
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          Take-offs
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold text-ink">{takeoff.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {canMeasure ? (
                <SimpleDropdown
                  options={AUDIENCE_OPTIONS}
                  value={takeoff.audience}
                  ariaLabel="Kind of work"
                  onChange={(audience) =>
                    // the words change; sizes keep the unit the person chose
                    update.mutate({ audience }, { onError: (err) => toast(getApiErrorMessage(err, "Could not change the kind of work."), "error") })
                  }
                />
              ) : (
                <Badge tone="info">{TAKEOFF_AUDIENCE_META[takeoff.audience].label}</Badge>
              )}
              {takeoff.proposalId ? (
                <Link to={`/precon/estimates/${takeoff.proposalId}`} className="text-caption-l font-medium text-primary-600 hover:underline">
                  Open the linked estimate
                </Link>
              ) : (
                <Badge tone="neutral">No estimate</Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-caption-m font-medium text-ink-muted" id="unit-label">Sizes in</span>
              {canMeasure ? (
                <FilterTabs
                  items={UNIT_TABS}
                  value={takeoff.lengthUnit}
                  ariaLabel="Unit for sizes"
                  onChange={(lengthUnit) =>
                    update.mutate({ lengthUnit }, { onError: (err) => toast(getApiErrorMessage(err, "Could not change the unit."), "error") })
                  }
                />
              ) : (
                <Badge tone="neutral">{takeoff.lengthUnit}</Badge>
              )}
            </div>
            {canLink ? (
              <Button variant="secondary" onClick={() => (takeoff.proposalId ? setUnlinking(true) : setLinking(true))}>
                {takeoff.proposalId ? "Unlink from the estimate" : "Link to an estimate"}
              </Button>
            ) : null}
            {canDelete ? (
              <Button variant="ghost" aria-label="Delete this take-off" title="Delete this take-off" onClick={() => setDeleting(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <section className="flex flex-col gap-3" aria-label="Drawings">
        <SectionHeading
          title="Drawings"
          note={drawings.length === 0 ? "" : `${current} current${drawings.length > current ? `, ${drawings.length - current} superseded` : ""}`}
        />
        <TakeoffDrawings folder={folder} loading={false} />
      </section>

      <section className="flex flex-col gap-3" aria-label="Documents">
        <SectionHeading title="Documents" note={measured > 0 ? "Ask Panda AI for what you need. Each document says when the measurements have moved on without it." : ""} />
        <TakeoffDocuments takeoffId={takeoff.id} measured={measured} hasDrawings={drawings.length > 0} plain={takeoff.audience !== "surveyor"} />
      </section>

      {canLink ? <LinkProposalDialog takeoffId={takeoff.id} open={linking} onOpenChange={setLinking} /> : null}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        variant="danger"
        title={`Delete ${takeoff.title}?`}
        description={
          takeoff.proposalId
            ? "This take-off is linked to an estimate. Unlink it first, then delete it."
            : "Its drawings, measurements and documents are deleted for everyone. This cannot be undone."
        }
        confirmLabel="Delete take-off"
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              toast(`${takeoff.title} deleted.`, "success");
              navigate("/measure", { replace: true });
            },
            onError: (err) => {
              setDeleting(false);
              toast(getApiErrorMessage(err, "Could not delete the take-off."), "error");
            },
          })
        }
      />
      <ConfirmDialog
        open={unlinking}
        onOpenChange={setUnlinking}
        title="Unlink this take-off from the estimate?"
        description="Its drawings and measurements leave the estimate and stay here. Documents added on the estimate itself stay with the estimate."
        confirmLabel="Unlink"
        loading={unlink.isPending}
        onConfirm={() =>
          unlink.mutate(undefined, {
            onSuccess: () => {
              setUnlinking(false);
              toast("Take-off unlinked from the estimate.", "success");
            },
            onError: (err) => {
              setUnlinking(false);
              toast(getApiErrorMessage(err, "Could not unlink the take-off."), "error");
            },
          })
        }
      />
    </div>
  );
}
