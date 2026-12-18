import { Download, Ruler } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { filesApi } from "@/api/files";
import type { RegisteredDocument } from "@/api/tenders";
import { formatCompactFileSize, formatShortDate } from "@/lib/formatters";
import { HAND_MEASURABLE_PLAN } from "@/lib/precon-meta";
import { DISCIPLINE_LABEL, DOCUMENT_KIND_LABEL } from "@/lib/tender-meta";
import { cn } from "@/lib/utils";

const DASH = <span className="text-ink-muted" aria-label="Not set">–</span>;
const ICON_BUTTON =
  "flex size-8 items-center justify-center text-ink-muted outline-none transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-grey-100 hover:text-ink focus-visible:bg-grey-100 focus-visible:text-ink active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100";

interface RowProps {
  document: RegisteredDocument;
  /** Just added in this visit: the row is tinted for a moment so the eye finds where it landed. */
  fresh: boolean;
  replacedBy: RegisteredDocument | undefined;
  takeoffs: number;
  canEdit: boolean;
  canMeasure: boolean;
  onOpen(document: RegisteredDocument): void;
  onMeasure(document: RegisteredDocument): void;
  onRemove(document: RegisteredDocument): void;
}

function DocumentRow({ document, fresh, replacedBy, takeoffs, canEdit, canMeasure, onOpen, onMeasure, onRemove }: RowProps) {
  const superseded = document.revisionStatus === "superseded";
  const measurable = !superseded && document.kind === "drawing" && HAND_MEASURABLE_PLAN.test(document.fileName);
  return (
    <TableRow onClick={() => onOpen(document)} className={cn(superseded && "text-ink-muted", fresh && "row-just-added")}>
      <TableCell className="hidden w-28 whitespace-nowrap font-medium md:table-cell">{document.sheetCode ?? DASH}</TableCell>
      <TableCell>
        {/* the title is a real button, so the details open from the keyboard too */}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(document);
          }}
          className={cn("text-left font-medium outline-none hover:underline focus-visible:underline", superseded ? "text-ink-muted" : "text-ink")}
        >
          {/* on a narrow screen the sheet number leads the title, since its own column is gone */}
          {document.sheetCode ? <span className="md:hidden">{document.sheetCode} · </span> : null}
          {document.label ?? document.fileName}
        </button>
        <p className="text-xs text-ink-muted md:hidden">
          {DOCUMENT_KIND_LABEL[document.kind]}
          {document.revision ? ` · Rev ${document.revision}` : ""}
        </p>
        <p className="text-xs text-ink-muted [overflow-wrap:anywhere]">
          {document.fileName} · {formatCompactFileSize(document.sizeBytes)}
          {takeoffs > 0 ? ` · ${takeoffs} take-off${takeoffs === 1 ? "" : "s"}` : ""}
        </p>
      </TableCell>
      <TableCell className="hidden whitespace-nowrap md:table-cell">
        {DOCUMENT_KIND_LABEL[document.kind]}
        {document.discipline ? <span className="block text-xs text-ink-muted">{DISCIPLINE_LABEL[document.discipline]}</span> : null}
      </TableCell>
      <TableCell className="hidden w-16 whitespace-nowrap tabular-nums md:table-cell">{document.revision ?? DASH}</TableCell>
      <TableCell className="hidden whitespace-nowrap lg:table-cell">
        {document.issueName ?? DASH}
        {document.issueDate ? <span className="block text-xs tabular-nums text-ink-muted">{formatShortDate(document.issueDate)}</span> : null}
      </TableCell>
      <TableCell className="whitespace-nowrap max-md:w-px">
        {superseded ? (
          <>
            <Badge tone="neutral">Superseded</Badge>
            {replacedBy ? <span className="mt-0.5 block text-xs text-ink-muted">by {replacedBy.revision ? `Rev ${replacedBy.revision}` : "a newer file"}</span> : null}
          </>
        ) : (
          <Badge tone="success" dot>Current</Badge>
        )}
      </TableCell>
      <TableCell className="hidden whitespace-nowrap tabular-nums text-ink-muted lg:table-cell">{formatShortDate(document.receivedOn ?? document.uploadedAt)}</TableCell>
      <TableCell align="right" className="w-px whitespace-nowrap md:w-32" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-end">
          {measurable && canMeasure ? (
            <button type="button" className={ICON_BUTTON} onClick={() => onMeasure(document)} aria-label={`Measure ${document.sheetCode ?? document.fileName}`} title="Measure this drawing">
              <Ruler className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          ) : null}
          <a className={ICON_BUTTON} href={filesApi.downloadUrl(document.fileId)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${document.fileName}`} title="Open the file">
            <Download className="size-4" strokeWidth={1.5} aria-hidden="true" />
          </a>
          {canEdit ? (
            <RowActionsMenu
              ariaLabel={`Actions for ${document.sheetCode ?? document.fileName}`}
              onEdit={() => onOpen(document)}
              editLabel="Edit details"
              onDelete={() => onRemove(document)}
              deleteLabel="Remove from the register"
            />
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}

interface DocumentTableProps {
  documents: RegisteredDocument[];
  all: RegisteredDocument[];
  takeoffsByPlan: Map<string, number>;
  freshIds: ReadonlySet<string>;
  canEdit: boolean;
  canMeasure: boolean;
  onOpen(document: RegisteredDocument): void;
  onMeasure(document: RegisteredDocument): void;
  onRemove(document: RegisteredDocument): void;
}

/** The document register: one row per file, with the facts a surveyor checks before pricing from it. */
export function DocumentTable({ documents, all, takeoffsByPlan, freshIds, ...row }: DocumentTableProps) {
  const byId = new Map(all.map((d) => [d.id, d]));
  return (
    <div className="overflow-hidden border border-line">
      {/* tighter cells on a narrow screen, so the title keeps most of the width */}
      <Table className="max-md:[&_td]:px-3 max-md:[&_th]:px-3">
        <TableHead>
          <tr>
            <TableHeaderCell className="hidden md:table-cell">Number</TableHeaderCell>
            <TableHeaderCell>Title</TableHeaderCell>
            <TableHeaderCell className="hidden md:table-cell">Kind</TableHeaderCell>
            <TableHeaderCell className="hidden md:table-cell">Rev</TableHeaderCell>
            <TableHeaderCell className="hidden lg:table-cell">Issue</TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
            <TableHeaderCell className="hidden lg:table-cell">Received</TableHeaderCell>
            <TableHeaderCell align="right">
              <span className="sr-only">Actions</span>
            </TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {documents.map((document) => (
            <DocumentRow
              key={document.id}
              document={document}
              fresh={freshIds.has(document.id)}
              replacedBy={document.supersededByPlanId ? byId.get(document.supersededByPlanId) : undefined}
              takeoffs={takeoffsByPlan.get(document.id) ?? 0}
              {...row}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
DocumentTable.displayName = "DocumentTable";
