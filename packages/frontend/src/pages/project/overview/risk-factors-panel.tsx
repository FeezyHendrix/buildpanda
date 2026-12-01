import { ContentText } from "@/components/molecules/rich-content";
import { useState } from "react";
import { RowActionsMenu } from "@/components/molecules/row-actions-menu";
import { CardHeaderLink, OverviewCard } from "./overview-card";
import { Badge } from "@/components/atoms/badge";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import { UpsertRiskDialog, type UpsertRiskValues } from "@/components/molecules/upsert-risk-dialog";
import { useCreateRiskFactor, useDeleteRiskFactor, useEditRiskFactor } from "@/hooks/use-risks";
import type { RiskFactor } from "@/lib/project-types";
import { errorMessage } from "@/lib/api-error";

const RISK_SEVERITY_TONE: Record<
  RiskFactor["severity"],
  "success" | "warning" | "danger"
> = {
  Low: "success",
  Medium: "warning",
  High: "danger",
};

export function RiskFactorsPanel({
  projectId,
  risks,
  className,
}: {
  projectId: string;
  risks: RiskFactor[];
  className?: string;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const createRisk = useCreateRiskFactor();

  function handleCreate(values: UpsertRiskValues): void {
    createRisk.mutate(
      { projectId, ...values },
      { onSuccess: () => setCreateOpen(false) },
    );
  }

  return (
    <OverviewCard
      title="Risk Factors"
      className={className}
      action={<CardHeaderLink to={`/project/${projectId}/risks`}>Risk Register</CardHeaderLink>}
    >
      <div>
        {risks.length === 0 ? (
          <EmptyState
            variant="inline"
            className="px-3.5"
            title="No active risks yet"
            description="Add a risk factor to track and mitigate issues on this project."
          />
        ) : (
          <ul className="divide-y divide-[#EEEEEE]">
            {risks.map((risk) => (
              <RiskFactorRow key={risk.id} projectId={projectId} risk={risk} />
            ))}
          </ul>
        )}

      </div>

      <UpsertRiskDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        onSubmit={handleCreate}
        isSubmitting={createRisk.isPending}
        error={createRisk.error ? errorMessage(createRisk.error) : null}
      />
    </OverviewCard>
  );
}

function RiskFactorRow({
  projectId,
  risk,
}: {
  projectId: string;
  risk: RiskFactor;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const editRisk = useEditRiskFactor();
  const deleteRisk = useDeleteRiskFactor();

  function handleEdit(values: UpsertRiskValues): void {
    editRisk.mutate(
      { projectId, riskId: risk.id, ...values },
      { onSuccess: () => setEditOpen(false) },
    );
  }

  function handleDelete(): void {
    deleteRisk.mutate({ projectId, riskId: risk.id });
  }

  return (
    <li className="flex items-start gap-3 px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-caption-l font-semibold text-black-500">{risk.title}</p>
          <Badge tone={RISK_SEVERITY_TONE[risk.severity]} size="sm">
            {risk.severity}
          </Badge>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-grey-450"><ContentText value={risk.description} /></p>
      </div>
      <RowActionsMenu
        appearance="house"
        ariaLabel={`Actions for ${risk.title}`}
        items={[
          { label: "Edit", onSelect: () => setEditOpen(true) },
          { label: "Delete", tone: "danger", onSelect: () => setDeleteOpen(true) },
        ]}
      />

      <UpsertRiskDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        mode="edit"
        initial={risk}
        onSubmit={handleEdit}
        isSubmitting={editRisk.isPending}
        error={editRisk.error ? errorMessage(editRisk.error) : null}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={handleDelete}
        title="Delete risk factor"
        description="This permanently removes the risk factor. This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
      />
    </li>
  );
}
