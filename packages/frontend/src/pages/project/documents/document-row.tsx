import { useState } from "react";
import { ReactSVG } from "react-svg";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/atoms/dropdown-menu";
import {
  UpsertDocumentDialog,
  type UpsertDocumentValues,
} from "@/components/molecules/upsert-document-dialog";
import { DocumentVersionsDialog } from "@/components/molecules/document-versions-dialog";
import { FileViewerDialog } from "@/components/molecules/file-viewer-dialog";
import {
  documentVersionViewUrl,
  useCreateShare,
  useDeleteDocument,
  useEditDocument,
} from "@/hooks/use-documents";
import { getApiErrorMessage, getApiErrorStatus } from "@/lib/api-error";
import { formatShortDate } from "@/lib/formatters";
import { toast } from "@/lib/toast";
import type { DocumentCategory, ProjectDocument } from "@/lib/project-types";
import { Badge } from "@/components";
import { getFileTypeIcon } from "@/lib/file-type-icon";

function StatusBadge({ status }: { status: string }) {
  if (status === "Verified")
    return (
      <Badge tone="success" size="md">
        Verified
      </Badge>
    );
  if (status === "Expired")
    return (
      <Badge tone="danger" size="md">
        Expired
      </Badge>
    );
  return (
    <Badge tone="neutral" variant='outline' size="md">
      Pending
    </Badge>
  );
}

/** One file in the register: open, share, version, edit or delete it. */
export function DocumentRow({
  doc,
  projectId,
  categories,
  canManage,
  onOpen,
}: {
  doc: ProjectDocument;
  projectId: string;
  categories: DocumentCategory[];
  canManage: boolean;
  onOpen?: (doc: ProjectDocument) => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const editDocument = useEditDocument();
  const deleteDocument = useDeleteDocument();
  const createShare = useCreateShare();

  function handleShare(): void {
    createShare.mutate(
      { projectId, documentId: doc.id },
      {
        onSuccess: async (share) => {
          try {
            await navigator.clipboard.writeText(share.url);
            setShareCopied(true);
            setTimeout(() => setShareCopied(false), 2000);
            toast("Share link copied to clipboard", "success");
          } catch {
            toast(`Share link: ${share.url}`, "success");
          }
        },
        onError: () => toast("Could not create share link", "error"),
      },
    );
  }

  const categoryId = doc.categoryId ?? categories.find((c) => c.name === doc.category)?.id ?? "";

  function handleEdit(values: UpsertDocumentValues): void {
    editDocument.mutate(
      { projectId, documentId: doc.id, categoryId: values.categoryId },
      {
        onSuccess: () => {
          setEditOpen(false);
          toast("Document updated", "success");
        },
      },
    );
  }

  function handleDelete(): void {
    deleteDocument.mutate(
      { projectId, documentId: doc.id },
      {
        onSuccess: () => toast("Document deleted", "success"),
        onError: (err) => {
          const status = getApiErrorStatus(err);
          if (status !== 401 && status !== 403) toast(getApiErrorMessage(err), "error");
        },
      },
    );
  }

  return (
    <>
      <tr className="hover:bg-[#FAFAFA]">
        {/* File Name */}
        <td className="px-6 py-3.5">
          <div className="flex items-center gap-3">
            <ReactSVG src={getFileTypeIcon(doc.fileName)} className="shrink-0" />
            <div className="min-w-0">
              {doc.currentVersionId ? (
                // The name is where people click to open a drawing; the menu alone hid it.
                <button
                  type="button"
                  onClick={() => (onOpen ? onOpen(doc) : setViewerOpen(true))}
                  className="block max-w-full truncate text-left text-sm font-medium text-[#111827] underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-gray-900/10"
                >
                  {doc.fileName}
                </button>
              ) : (
                <p className="truncate text-sm font-medium text-[#111827]">{doc.fileName}</p>
              )}
              <p className="text-xs text-[#9CA3AF]">
                {doc.size}{doc.versionNo > 0 ? ` · v${doc.versionNo}` : ""}
              </p>
            </div>
          </div>
        </td>

        {/* Category */}
        <td className="px-6 py-3.5 text-sm text-[#6B7280]">{doc.category}</td>

        {/* Status */}
        <td className="px-6 py-3.5">
          <StatusBadge status={doc.status} />
        </td>

        {/* Date Uploaded */}
        <td className="whitespace-nowrap px-6 py-3.5 text-sm text-[#6B7280]">
          {formatShortDate(doc.uploadedAt) || "—"}
        </td>

        {/* Actions */}
        <td className="px-3 py-3.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="flex size-7 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#374151]"
                  aria-label="Document actions"
                />
              }
            >
              {/* Info circle icon matching design */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[160px] p-1">
              {doc.currentVersionId && (
                <DropdownMenuItem
                  onSelect={() => (onOpen ? onOpen(doc) : setViewerOpen(true))}
                  className="text-[13px]"
                >
                  View
                </DropdownMenuItem>
              )}
              {doc.currentVersionId && (
                <DropdownMenuItem
                  onSelect={handleShare}
                  className="text-[13px]"
                >
                  {shareCopied ? "Copied!" : "Share"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onSelect={() => setVersionsOpen(true)}
                className="text-[13px]"
              >
                Versions{doc.versionCount > 1 ? ` (${doc.versionCount})` : ""}
              </DropdownMenuItem>
              {canManage && (
                <>
                  <DropdownMenuItem
                    onSelect={() => setEditOpen(true)}
                    className="text-[13px]"
                  >
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    tone="danger"
                    onSelect={() => setDeleteOpen(true)}
                    className="text-[13px]"
                  >
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </td>
      </tr>

      <UpsertDocumentDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        projectId={projectId}
        mode="edit"
        initial={{ categoryId }}
        onSubmit={handleEdit}
        isSubmitting={editDocument.isPending}
        error={editDocument.error ? getApiErrorMessage(editDocument.error) : null}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={handleDelete}
        title="Delete document"
        description="This permanently removes the document. This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
      />

      <DocumentVersionsDialog
        open={versionsOpen}
        onOpenChange={setVersionsOpen}
        projectId={projectId}
        document={doc}
        canManage={canManage}
      />

      {doc.currentVersionId && (
        <FileViewerDialog
          open={viewerOpen}
          onOpenChange={setViewerOpen}
          title={doc.fileName}
          fileName={doc.fileName}
          url={documentVersionViewUrl(projectId, doc.id, doc.currentVersionId)}
          status={doc.status}
          fileSize={doc.size}
        />
      )}
    </>
  );
}
