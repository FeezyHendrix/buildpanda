import { FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";
import { AskPandaBar } from "@/components/molecules/precon-assist/ask-panda-bar";
import type { TakeoffDocumentSummary } from "@/api/takeoff-documents";
import { useDocumentAccess, useDocumentWrites, useTakeoffDocuments } from "@/hooks/use-takeoff-documents";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatTimeAgo } from "@/lib/formatters";
import { DOCUMENT_KIND_LABEL, statusLabel } from "@/lib/takeoff-document-meta";
import { toast } from "@/lib/toast";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

const STARTERS: Record<"plain" | "surveyor", readonly string[]> = {
  plain: ["A cabinet schedule for the workshop", "A quote for my client", "An order list for my supplier"],
  surveyor: ["A priced summary by element", "A quantities schedule for tender", "An order list for procurement"],
};

interface Props {
  takeoffId: string;
  /** Measurements in the folder; a document needs at least one. */
  measured: number;
  plain: boolean;
}

function DocumentRow({ takeoffId, document, canEdit, onUpdate, updating }: { takeoffId: string; document: TakeoffDocumentSummary; canEdit: boolean; onUpdate: () => void; updating: boolean }) {
  const meta = [DOCUMENT_KIND_LABEL[document.kind], `${document.lineCount} line${document.lineCount === 1 ? "" : "s"}`, document.total !== null ? naira.format(document.total) : null].filter(Boolean);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-none bg-accent-50 text-accent-600">
        <FileText className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <Link to={`/measure/${takeoffId}/documents/${document.id}`} className="block truncate text-caption-l font-medium text-ink hover:underline">
          {document.title}
        </Link>
        <p className="truncate text-caption-m text-ink-muted">
          {meta.join(" · ")} · made {formatTimeAgo(document.createdAt)}
        </p>
      </div>
      <Badge tone={document.status.upToDate ? "success" : "warning"} dot>
        {statusLabel(document.status)}
      </Badge>
      {!document.status.upToDate && canEdit ? (
        <Button size="sm" variant="secondary" loading={updating} onClick={onUpdate}>
          Update
        </Button>
      ) : null}
    </li>
  );
}
DocumentRow.displayName = "DocumentRow";

/**
 * What the take-off produces. The person asks in their own words; Panda AI
 * plans the document and every figure in it comes from the measurements. Each
 * document says when the measurements have moved on without it.
 */
export function TakeoffDocuments({ takeoffId, measured, plain }: Props) {
  const { canEdit } = useDocumentAccess();
  const { data: documents = [], isPending, isError } = useTakeoffDocuments(takeoffId);
  const { create, refresh } = useDocumentWrites(takeoffId);
  const nothingMeasured = measured === 0;

  return (
    <div className="flex flex-col gap-3">
      {canEdit ? (
        <AskPandaBar
          label="Ask Panda AI for a document"
          disabled={nothingMeasured || create.isPending}
          starters={plain ? STARTERS.plain : STARTERS.surveyor}
          placeholder={nothingMeasured ? "Measure a drawing first, then ask for a document here" : "Ask for a document: a schedule, a quote, an order list"}
          onAsk={(request) => create.mutate(request, { onError: (error) => toast(getApiErrorMessage(error, "Panda AI could not make that document."), "error") })}
        />
      ) : null}

      {isPending ? (
        <div className="flex justify-center py-6">
          <Spinner size="sm" />
        </div>
      ) : isError ? (
        <p className="rounded-none border border-line px-4 py-3 text-caption-l text-ink-muted">Could not load the documents. Refresh the page to try again.</p>
      ) : documents.length === 0 && !create.isPending ? (
        <p className="rounded-none border border-dashed border-line px-4 py-5 text-center text-caption-l text-ink-muted">
          {nothingMeasured ? "Documents appear here once something is measured." : canEdit ? "No documents yet. Ask for one above." : "No documents have been made from this take-off."}
        </p>
      ) : (
        <ul className="divide-y divide-line-hair rounded-none border border-line bg-white">
          {create.isPending ? (
            <li className="flex items-center gap-3 px-4 py-3 text-caption-l text-ink-muted">
              <Spinner size="xs" />
              Panda is writing “{create.variables}” from your measurements
            </li>
          ) : null}
          {documents.map((document) => (
            <DocumentRow
              key={document.id}
              takeoffId={takeoffId}
              document={document}
              canEdit={canEdit}
              updating={refresh.isPending && refresh.variables === document.id}
              onUpdate={() => refresh.mutate(document.id, { onError: (error) => toast(getApiErrorMessage(error, "Could not update the document."), "error") })}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
TakeoffDocuments.displayName = "TakeoffDocuments";
