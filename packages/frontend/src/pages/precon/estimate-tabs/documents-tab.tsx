import { useDeferredValue, useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { SearchInput } from "@/components/atoms/search-input";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import { SimpleDropdown } from "@/components/molecules/simple-dropdown";
import { DOCUMENT_KINDS, type DocumentKind, type RegisteredDocument } from "@/api/tenders";
import { useAbility } from "@/contexts/ability-context";
import { usePreconSessions } from "@/hooks/use-precon";
import { useDeletePlan } from "@/hooks/use-proposals";
import { useTenderBasis, useTenderDocuments } from "@/hooks/use-tender";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { DOCUMENT_KIND_LABEL } from "@/lib/tender-meta";
import { cn } from "@/lib/utils";
import { BasisStrip } from "./documents/basis-strip";
import { DocumentDrawer } from "./documents/document-drawer";
import { DocumentTable } from "./documents/document-table";
import { IntakeList } from "./documents/intake-list";
import { MeasureLauncher } from "./documents/measure-launcher";
import type { DocumentIntake } from "./documents/use-document-intake";

const ACCEPT = ".pdf,.dwg,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv,.docx";
const SCOPE_OPTIONS = [
  { value: "current", label: "Current only" },
  { value: "all", label: "With superseded" },
] as const;
type KindFilter = "all" | DocumentKind;

/** Drawings first, then by sheet number the way a drawing list reads; a superseded revision sits under the one that replaced it. */
function byRegisterOrder(a: RegisteredDocument, b: RegisteredDocument): number {
  const kind = DOCUMENT_KINDS.indexOf(a.kind) - DOCUMENT_KINDS.indexOf(b.kind);
  if (kind !== 0) return kind;
  if (a.sheetCode !== b.sheetCode) {
    if (a.sheetCode === null) return 1;
    if (b.sheetCode === null) return -1;
    return a.sheetCode.localeCompare(b.sheetCode, undefined, { numeric: true, sensitivity: "base" });
  }
  if (a.revisionStatus !== b.revisionStatus) return a.revisionStatus === "current" ? -1 : 1;
  return (a.label ?? a.fileName).localeCompare(b.label ?? b.fileName, undefined, { numeric: true, sensitivity: "base" }) || b.uploadedAt.localeCompare(a.uploadedAt);
}

interface Props {
  proposalId: string;
  jobProfile: string | null;
  intake: DocumentIntake;
}

/**
 * The document register: every drawing, specification, addendum and bill this
 * estimate is priced on. Adding a file stores and lists it. Nothing is
 * analysed until a person asks, and a revision replaces a sheet only when a
 * person says so.
 */
export function DocumentsTab({ proposalId, jobProfile, intake }: Props) {
  const ability = useAbility();
  const canEdit = ability.can("update", "proposals");
  const canMeasure = ability.can("measure", "takeoffs");
  const { data: documents = [], isPending, isError } = useTenderDocuments(proposalId);
  const { data: basis } = useTenderBasis(proposalId);
  const { data: sessions = [] } = usePreconSessions(proposalId);
  const remove = useDeletePlan(proposalId);

  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [scope, setScope] = useState<(typeof SCOPE_OPTIONS)[number]["value"]>("current");
  const [openId, setOpenId] = useState<string | null>(null);
  const [measureTarget, setMeasureTarget] = useState<RegisteredDocument | null>(null);
  const [removeTarget, setRemoveTarget] = useState<RegisteredDocument | null>(null);
  const needle = useDeferredValue(search.trim().toLowerCase());

  const inScope = documents.filter((d) => scope === "all" || d.revisionStatus === "current").sort(byRegisterOrder);
  const shown = inScope.filter(
    (d) =>
      (kind === "all" || d.kind === kind) &&
      (!needle || [d.sheetCode, d.label, d.fileName, d.issueName, d.revision].some((value) => value?.toLowerCase().includes(needle))),
  );
  const kindCounts = new Map<KindFilter, number>([["all", inScope.length]]);
  for (const d of inScope) kindCounts.set(d.kind, (kindCounts.get(d.kind) ?? 0) + 1);
  const takeoffsByPlan = new Map<string, number>();
  for (const s of sessions) if (s.planId && s.supersededBy === null) takeoffsByPlan.set(s.planId, (takeoffsByPlan.get(s.planId) ?? 0) + 1);
  const filtered = kind !== "all" || needle.length > 0;

  function takeIn(files: FileList | null) {
    if (files && files.length > 0) intake.addFiles([...files]);
  }
  function onDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (canEdit) takeIn(event.dataTransfer.files);
  }
  const dropHandlers = canEdit
    ? {
        onDragEnter: (event: DragEvent) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          dragDepth.current += 1;
          setDragging(true);
        },
        onDragLeave: () => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        },
        onDragOver: (event: DragEvent) => event.preventDefault(),
        onDrop,
      }
    : {};

  // confirming the basis is this tab's main act once files are in, so adding more is the quieter button
  const addButton = canEdit ? (
    <Button variant={documents.length === 0 ? "primary" : "outline"} onClick={() => fileInput.current?.click()}>
      <Upload className="size-4" strokeWidth={1.75} aria-hidden="true" />
      Add documents
    </Button>
  ) : null;

  return (
    <div className="relative flex flex-col gap-4" {...dropHandlers}>
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          takeIn(event.target.files);
          // let the same file be chosen again after a skip or a failure
          event.target.value = "";
        }}
      />

      {basis ? <BasisStrip proposalId={proposalId} basis={basis} /> : null}
      <IntakeList intake={intake} />

      {isPending ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="md" />
        </div>
      ) : isError ? (
        <EmptyState title="The register did not load" description="Check your connection, then reload the page." />
      ) : documents.length === 0 ? (
        intake.items.length === 0 ? (
          <EmptyState
            title="No documents yet"
            description={
              canEdit
                ? "Add the drawings, specifications, addenda and any client bill this estimate is priced on. Adding a file stores and lists it. Nothing is analysed until you ask. PDF, DWG, images, Excel and Word files are accepted."
                : "No drawing, specification or bill has been added to this estimate."
            }
            action={addButton ?? undefined}
          />
        ) : null
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full max-w-xs">
              <SearchInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by number, title or file" aria-label="Search documents" />
            </div>
            <FilterTabs
              items={(["all", ...DOCUMENT_KINDS] as const)
                .filter((value) => value === "all" || kindCounts.has(value))
                .map((value) => ({ value, label: value === "all" ? "All" : DOCUMENT_KIND_LABEL[value], count: kindCounts.get(value) ?? 0 }))}
              value={kind}
              onChange={setKind}
              ariaLabel="Show documents by kind"
            />
            <SimpleDropdown options={SCOPE_OPTIONS} value={scope} onChange={setScope} ariaLabel="Current or superseded documents" />
            <div className="ml-auto flex items-center gap-3">
              <p className="text-sm tabular-nums text-ink-muted">
                {shown.length === inScope.length ? `${inScope.length} document${inScope.length === 1 ? "" : "s"}` : `${shown.length} of ${inScope.length}`}
              </p>
              {addButton}
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              variant="inline"
              title="Nothing matches"
              description={filtered ? "No document fits this search and kind." : "Every document here has been superseded."}
              action={
                filtered
                  ? { label: "Clear filters", onClick: () => { setSearch(""); setKind("all"); } }
                  : { label: "Show superseded", onClick: () => setScope("all") }
              }
            />
          ) : (
            <DocumentTable
              documents={shown}
              all={documents}
              takeoffsByPlan={takeoffsByPlan}
              freshIds={intake.freshIds}
              canEdit={canEdit}
              canMeasure={canMeasure}
              onOpen={(document) => setOpenId(document.id)}
              onMeasure={setMeasureTarget}
              onRemove={setRemoveTarget}
            />
          )}
        </>
      )}

      {/* a drop anywhere on the tab adds to the register; the veil says so before the files land */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed border-primary-500 bg-primary-50/90",
          "transition-opacity duration-150 ease-out motion-reduce:transition-none",
          dragging ? "opacity-100" : "opacity-0",
        )}
      >
        <p className="text-caption-l font-semibold text-primary-600">Drop to add to the register</p>
      </div>

      <DocumentDrawer proposalId={proposalId} document={documents.find((d) => d.id === openId) ?? null} canEdit={canEdit} onClose={() => setOpenId(null)} />
      <MeasureLauncher
        proposalId={proposalId}
        target={measureTarget ? { id: measureTarget.id, fileName: measureTarget.fileName } : null}
        sessions={sessions}
        jobProfile={jobProfile}
        onClose={() => setMeasureTarget(null)}
      />
      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        variant="danger"
        title={`Remove ${removeTarget?.sheetCode ?? "this document"} from the register?`}
        description={removeTarget ? `${removeTarget.fileName} will be removed from this estimate. Take-offs already measured from it are kept. The basis will need confirming again.` : undefined}
        confirmLabel="Remove document"
        loading={remove.isPending}
        onConfirm={() => {
          if (!removeTarget) return;
          remove.mutate(removeTarget.id, {
            onSuccess: () => setRemoveTarget(null),
            onError: (err) => toast(getApiErrorMessage(err, "The document was not removed."), "error"),
          });
        }}
      />
    </div>
  );
}
DocumentsTab.displayName = "DocumentsTab";
