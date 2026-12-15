import { Spinner } from "@/components/atoms/spinner";
import { QueryError } from "@/components/molecules/query-error";
import { useNavigate } from "react-router-dom";
import { FileText } from "lucide-react";
import { CreateButton } from "@/components/molecules/create-button";
import { EmptyState } from "@/components/molecules/empty-state";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { UploadDocumentDialog } from "@/components/molecules/upload-document-dialog";
import { useProjectContext } from "@/layouts/project-layout";
import {
  useProjectDocumentCategories,
  useProjectDocuments,
} from "@/hooks/use-documents";
import { canResourceAction } from "@/lib/project-types";
import { DocumentsTable } from "./documents/documents-table";
import { useDocumentUpload } from "./documents/use-document-upload";

export default function ProjectPlans() {
  useSetPageTitle("Plans", "Drawings and schematics with full revision history.");

  const { project, access } = useProjectContext();
  const navigate = useNavigate();
  const canManage = Boolean(access && canResourceAction(access, "documents", "upload"));
  const { data: categories = [] } = useProjectDocumentCategories(project.id);
  const { data: documents = [], isPending, error, refetch } = useProjectDocuments(project.id);
  const uploader = useDocumentUpload(project.id, "Plan uploaded");

  const planCategories = categories.filter((c) => c.group === "plan");
  const planDocuments = documents.filter((d) => d.group === "plan");

  return (
    <div className="w-full px-4 py-6 lg:px-8">
      {canManage ? (
        <div className="mb-6 flex justify-end">
          <CreateButton size="lg" onClick={() => uploader.handleOpenChange(true)}>
            Upload plan
          </CreateButton>
        </div>
      ) : null}

      <UploadDocumentDialog
        open={uploader.open}
        onOpenChange={uploader.handleOpenChange}
        categories={planCategories}
        isSubmitting={uploader.isUploading}
        progress={uploader.progress}
        error={uploader.error}
        onSubmit={uploader.upload}
      />

      {/* the table carries the one search, the date range and the status filter */}
      <section>
        {error ? <QueryError error={error} retry={refetch} noun="plans" /> : isPending ? <Spinner size="md" /> : planDocuments.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title="No plans yet"
            description="Upload drawings and schematics to keep every revision in one place."
            action={canManage ? { label: "Upload plan", onClick: () => uploader.handleOpenChange(true) } : undefined}
          />
        ) : <DocumentsTable
          documents={planDocuments}
          emptyMessage="No plans uploaded yet."
          projectId={project.id}
          categories={planCategories}
          canManage={canManage}
          onOpenDocument={(doc) => navigate(`/project/${project.id}/plans/review?sheet=${doc.id}`)}
        />}
      </section>
    </div>
  );
}
