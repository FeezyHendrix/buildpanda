import { useState } from "react";
import { ChevronLeft, Download, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { Spinner } from "@/components/atoms/spinner";
import { EmptyState } from "@/components/molecules/empty-state";
import type { DocumentColumn, DocumentLine, TakeoffDocument } from "@/api/takeoff-documents";
import type { LengthUnit } from "@/api/takeoffs";
import { useDocumentAccess, useDocumentWrites, useTakeoffDocument } from "@/hooks/use-takeoff-documents";
import { useTakeoffFolder } from "@/hooks/use-takeoffs";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatShortDate } from "@/lib/formatters";
import { displayMeasure } from "@/lib/measure-profile";
import { DOCUMENT_KIND_LABEL, documentCsv, statusLabel } from "@/lib/takeoff-document-meta";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const money = (value: number | null): string => (value === null ? "" : naira.format(value));

const COLUMN_LABEL: Record<DocumentColumn, string> = { quantity: "Quantity", rate: "Rate", amount: "Amount", drawing: "Drawing" };

function cellFor(column: DocumentColumn, line: DocumentLine, lengthUnit: LengthUnit): string {
  if (column === "quantity") return displayMeasure(line.qty, line.unit, lengthUnit);
  if (column === "rate") return money(line.rate);
  if (column === "amount") return line.amount === null ? "Not priced" : money(line.amount);
  return line.drawing;
}

function saveCsv(document: TakeoffDocument) {
  const url = URL.createObjectURL(new Blob([documentCsv(document)], { type: "text/csv;charset=utf-8" }));
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = `${document.title.replace(/[^\w -]+/g, "").trim() || "document"}.csv`;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** A block of the person's own words on the sheet: saved when they leave the field. */
function EditableText({ value, placeholder, label, canEdit, onSave, className }: { value: string | null; placeholder: string; label: string; canEdit: boolean; onSave: (next: string | null) => void; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (!canEdit) return value ? <p className={cn("whitespace-pre-wrap", className)}>{value}</p> : null;
  return (
    <textarea
      aria-label={label}
      rows={Math.max(1, (draft ?? value ?? "").split("\n").length)}
      value={draft ?? value ?? ""}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft.trim() !== (value ?? "")) onSave(draft.trim() || null);
        setDraft(null);
      }}
      className={cn(
        "-mx-2 w-[calc(100%+1rem)] resize-none rounded-none border border-transparent bg-transparent px-2 py-1 outline-none placeholder:text-ink-muted hover:border-line focus:border-primary-500 print:placeholder:text-transparent",
        className,
      )}
    />
  );
}
EditableText.displayName = "EditableText";

// One document: the sheet as it will be read, printed or sent. The words are
// the person's to edit; the figures come from the measurements and move only
// through Update.
export default function TakeoffDocumentPage() {
  const { takeoffId = "", documentId = "" } = useParams<{ takeoffId: string; documentId: string }>();
  const navigate = useNavigate();
  const { canEdit } = useDocumentAccess();
  const { data: document, isPending, isError } = useTakeoffDocument(takeoffId, documentId);
  const { data: folder } = useTakeoffFolder(takeoffId);
  const { update, refresh, remove } = useDocumentWrites(takeoffId);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="md" />
      </div>
    );
  }
  if (isError || !document) {
    return (
      <div className="p-6">
        <EmptyState title="Document not found" description="It may have been deleted, or it belongs to another organization." />
      </div>
    );
  }

  const lengthUnit = folder?.takeoff.lengthUnit ?? "m";
  const save = (body: { title?: string; intro?: string | null; notes?: string | null }) =>
    update.mutate({ documentId: document.id, ...body }, { onError: (error) => toast(getApiErrorMessage(error, "Could not save the change."), "error") });
  const { status } = document;

  return (
    <div className="min-h-full bg-surface-alt pb-16 print:bg-white print:pb-0">
      <div className="sticky top-0 z-10 border-b border-line bg-white print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-6 py-2.5">
          <Link to={`/measure/${takeoffId}`} className="inline-flex items-center gap-1 text-caption-l font-medium text-primary-600 hover:underline">
            <ChevronLeft className="size-4" aria-hidden="true" />
            {folder?.takeoff.title ?? "Take-off"}
          </Link>
          <Badge tone={status.upToDate ? "success" : "warning"} dot className="ml-2">
            {statusLabel(status)}
          </Badge>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!status.upToDate && canEdit ? (
              <Button
                size="sm"
                loading={refresh.isPending}
                onClick={() => refresh.mutate(document.id, { onError: (error) => toast(getApiErrorMessage(error, "Could not update the document."), "error") })}
              >
                <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
                Update figures
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={() => window.print()}>
              <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
              Print or save PDF
            </Button>
            <Button size="sm" variant="secondary" onClick={() => saveCsv(document)}>
              <Download className="mr-1.5 size-3.5" aria-hidden="true" />
              CSV
            </Button>
            {canEdit ? (
              <Button size="sm" variant="ghost" aria-label="Delete this document" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!status.upToDate ? (
        <p className="mx-auto mt-4 max-w-4xl px-6 text-caption-l text-warning-700 print:hidden">
          The measurements moved on after this was made
          {status.added > 0 ? `. ${status.added} new measurement${status.added === 1 ? " is" : "s are"} not in it; ask for a new document to include ${status.added === 1 ? "it" : "them"}` : ""}.
        </p>
      ) : null}

      <article className="mx-auto mt-4 max-w-4xl rounded-none border border-line bg-white px-10 py-10 shadow-card print:mt-0 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="border-b border-line pb-5">
          {canEdit ? (
            <input
              aria-label="Document title"
              value={titleDraft ?? document.title}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                const next = titleDraft?.trim();
                if (next && next !== document.title) save({ title: next });
                setTitleDraft(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="-mx-2 w-[calc(100%+1rem)] rounded-none border border-transparent bg-transparent px-2 py-1 text-2xl font-semibold text-ink outline-none hover:border-line focus:border-primary-500"
            />
          ) : (
            <h1 className="text-2xl font-semibold text-ink">{document.title}</h1>
          )}
          <p className="mt-1 text-caption-l text-ink-muted">
            {DOCUMENT_KIND_LABEL[document.kind]} · {folder?.takeoff.title ?? "Take-off"} · {formatShortDate(document.refreshedAt)}
          </p>
          <EditableText value={document.intro} label="Opening note" placeholder="Add an opening note" canEdit={canEdit} onSave={(intro) => save({ intro })} className="mt-4 text-caption-l text-ink-subtle" />
        </header>

        {document.sections.map((section) => (
          <section key={section.heading} className="mt-7 break-inside-avoid">
            <h2 className="text-caption-l font-semibold text-ink">{section.heading}</h2>
            {/* fixed columns: the figures line up from one section to the next */}
            <table className="mt-2 w-full table-fixed text-left text-caption-l">
              <colgroup>
                <col />
                {document.columns.map((column) => (
                  <col key={column} className={column === "drawing" ? "w-44" : "w-36"} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-line text-caption-m font-semibold text-ink-muted">
                  <th scope="col" className="py-2 pr-4 font-semibold">Item</th>
                  {document.columns.map((column) => (
                    <th key={column} scope="col" className={cn("py-2 pl-4 font-semibold", column === "drawing" ? "text-left" : "text-right")}>
                      {COLUMN_LABEL[column]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.lines.map((line) => (
                  <tr key={line.rowId} className="border-b border-line-hair">
                    <td className="py-2.5 pr-4 text-ink">{line.description}</td>
                    {document.columns.map((column) => (
                      <td key={column} className={cn("whitespace-nowrap py-2.5 pl-4 tabular-nums", column === "drawing" ? "text-left text-ink-muted" : "text-right text-ink", column === "amount" && line.amount === null && "text-ink-muted")}>
                        {cellFor(column, line, lengthUnit)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {section.subtotal !== null && document.sections.length > 1 ? (
                <tfoot>
                  <tr>
                    <td colSpan={document.columns.length} className="py-2 pr-4 text-right text-caption-m text-ink-muted">Subtotal</td>
                    <td className="py-2 pl-4 text-right font-medium tabular-nums text-ink">{money(section.subtotal)}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </section>
        ))}

        {document.total !== null ? (
          <p className="mt-8 flex items-baseline justify-end gap-6 border-t border-gray-900 pt-3">
            <span className="text-caption-l font-semibold text-ink">Total</span>
            <span className="text-xl font-semibold tabular-nums text-ink">{money(document.total)}</span>
          </p>
        ) : null}

        <EditableText value={document.notes} label="Notes" placeholder="Add notes or terms" canEdit={canEdit} onSave={(notes) => save({ notes })} className="mt-8 text-caption-l text-ink-subtle" />
      </article>

      {document.leftOut.length > 0 ? (
        <p className="mx-auto mt-3 max-w-4xl px-6 text-caption-m text-warning-700 print:hidden">
          Not in this document: {document.leftOut.join(", ")}. Ask for a new document if {document.leftOut.length === 1 ? "it belongs" : "they belong"} here.
        </p>
      ) : null}
      <p className="mx-auto mt-3 max-w-4xl px-6 text-caption-m text-ink-muted print:hidden">
        Made from this request: “{document.request}”. Every figure comes from the take-off's measurements; edit a measurement, then choose Update figures.
      </p>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        variant="danger"
        title="Delete this document?"
        description={`“${document.title}” is removed. The measurements it was made from are not touched.`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(document.id, {
            onSuccess: () => navigate(`/measure/${takeoffId}`),
            onError: (error) => toast(getApiErrorMessage(error, "Could not delete the document."), "error"),
          })
        }
      />
    </div>
  );
}
