import { useState, useMemo } from "react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { CreateButton } from "@/components/molecules/create-button";
import { Card } from "@/components/atoms/card";
import { Spinner } from "@/components/atoms/spinner";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { ShieldIcon } from "@/components/atoms/project-nav-icons";
import { PageHeader } from "@/components/molecules/page-header";
import type { FilterTabItem } from "@/components/molecules/filter-tabs";
import { FilterPills } from "@/components/molecules/list-filter-bar";
import { EmptyState } from "@/components/molecules/empty-state";
import {
  UpsertPermitDialog,
  type UpsertPermitValues,
} from "@/components/molecules/upsert-permit-dialog";
import { useProjectContext } from "@/layouts/project-layout";
import {
  useCreatePermit,
  useDeletePermit,
  usePermits,
  useUpdatePermit,
} from "@/hooks/use-permits";
import { formatShortDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { canResourceAction, type Permit, type PermitStatus, type PermitUrgency } from "@/lib/project-types";
import { errorMessage } from "@/lib/api-error";
import { useProjectDocuments } from "@/hooks/use-documents";

const STATUS_META: Record<
  PermitStatus,
  { label: string; tone: "neutral" | "info" | "success" | "danger" | "warning" }
> = {
  NotStarted: { label: "Not started", tone: "neutral" },
  Applied: { label: "Applied", tone: "info" },
  Approved: { label: "Approved", tone: "success" },
  Rejected: { label: "Rejected", tone: "danger" },
  Expired: { label: "Expired", tone: "warning" },
};

function getExpiryLabel(permit: Permit): { text: string; tone: "danger" | "warning" | "success" | "neutral" } {
  switch (permit.urgency) {
    case "expired":
      return {
        text: permit.daysUntilExpiry === 0 ? "Expires today" : `Expired ${Math.abs(permit.daysUntilExpiry!)} day(s) ago`,
        tone: "danger",
      };
    case "expiringSoon":
      return {
        text: `Expires in ${permit.daysUntilExpiry} day(s)`,
        tone: "warning",
      };
    case "active":
      return {
        text: `Valid until ${formatShortDate(permit.expiryDate)}`,
        tone: "success",
      };
    case "none":
    default:
      return { text: "No expiry date", tone: "neutral" };
  }
}

function PermitCard({
  permit,
  canManage,
  onEdit,
  onDelete,
}: {
  permit: Permit;
  canManage: boolean;
  onEdit: (permit: Permit) => void;
  onDelete: (id: string) => void;
}) {
  const expiry = getExpiryLabel(permit);
  const statusMeta = STATUS_META[permit.status] || STATUS_META.NotStarted;

  const accentColor = 
    expiry.tone === "danger" ? "border-l-red-500" :
    expiry.tone === "warning" ? "border-l-amber-500" :
    expiry.tone === "success" ? "border-l-green-500" :
    "border-l-gray-300";

  return (
    <Card className={cn("overflow-hidden border-l-4", accentColor)}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between p-4 gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-gray-900">{permit.title}</span>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>
          
          <div className="text-sm text-gray-500 flex items-center gap-2">
            {permit.authority ? <span>{permit.authority}</span> : <span>Unknown authority</span>}
            {permit.referenceNo && (
              <>
                <span>·</span>
                <span>Ref {permit.referenceNo}</span>
              </>
            )}
          </div>

          <div className={cn(
            "text-sm font-medium",
            expiry.tone === "danger" ? "text-red-600" :
            expiry.tone === "warning" ? "text-amber-600" :
            expiry.tone === "success" ? "text-green-600" :
            "text-gray-500"
          )}>
            {expiry.text}
          </div>
        </div>
        
        {canManage && (
          <div className="flex items-center gap-2 self-start">
            <Button variant="ghost" onClick={() => onEdit(permit)}>
              Edit
            </Button>
            <Button variant="ghost" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => onDelete(permit.id)}>
              Delete
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

type UrgencyFilter = PermitUrgency | "all";
type UrgencyCounts = { expired: number; expiringSoon: number; active: number };

/** Only urgencies that actually occur get a tab, each carrying its count. */
function urgencyFilterItems(counts: UrgencyCounts): FilterTabItem<UrgencyFilter>[] {
  const items: FilterTabItem<UrgencyFilter>[] = [{ value: "all", label: "All" }];
  if (counts.expired > 0) items.push({ value: "expired", label: "Expired", count: counts.expired });
  if (counts.expiringSoon > 0) items.push({ value: "expiringSoon", label: "Expiring soon", count: counts.expiringSoon });
  if (counts.active > 0) items.push({ value: "active", label: "Active", count: counts.active });
  return items;
}

export default function ProjectPermits() {
  const { project, access } = useProjectContext();
  const canManage = Boolean(access && canResourceAction(access, "permits", "manage"));
  const { data: permits = [], isLoading } = usePermits(project.id);
  const { data: documents = [] } = useProjectDocuments(project.id);
  const createPermit = useCreatePermit();
  const updatePermit = useUpdatePermit();
  const deletePermit = useDeletePermit();

  const [createOpen, setCreateOpen] = useState(false);
  const [editPermit, setEditPermit] = useState<Permit | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [filterUrgency, setFilterUrgency] = useState<UrgencyFilter>("all");

  function handleCreate(values: UpsertPermitValues): void {
    createPermit.mutate(
      { projectId: project.id, ...values },
      { onSuccess: () => setCreateOpen(false) },
    );
  }
  function handleEdit(values: UpsertPermitValues): void {
    if (!editPermit) return;
    updatePermit.mutate(
      { projectId: project.id, permitId: editPermit.id, ...values },
      { onSuccess: () => setEditPermit(null) },
    );
  }

  const counts = useMemo(() => {
    return {
      expired: permits.filter(p => p.urgency === "expired").length,
      expiringSoon: permits.filter(p => p.urgency === "expiringSoon").length,
      active: permits.filter(p => p.urgency === "active").length,
    };
  }, [permits]);

  const filteredPermits = useMemo(() => {
    if (filterUrgency === "all") return permits;
    return permits.filter(p => p.urgency === filterUrgency);
  }, [permits, filterUrgency]);

  // Mutually exclusive groups: every permit lands in exactly one, so a permit is
  // never double-rendered (a future-dated NotStarted permit is "active" urgency,
  // not "other").
  const needsAttention = filteredPermits.filter(p => p.urgency === "expired" || p.urgency === "expiringSoon");
  const active = filteredPermits.filter(p => p.urgency === "active");
  const other = filteredPermits.filter(p => p.urgency === "none");

  return (
    <div className="w-full px-4 lg:px-6 pt-4 pb-8 sm:px-10">
      <PageHeader topBar
        title="Permits & Compliance"
        actions={
          canManage ? (
            <CreateButton onClick={() => setCreateOpen(true)}>Add permit</CreateButton>
          ) : null
        }
      />

      {!isLoading && permits.length > 0 && (
        <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
          <FilterPills
            items={urgencyFilterItems(counts)}
            value={filterUrgency}
            onChange={setFilterUrgency}
            ariaLabel="Filter permits by urgency"
          />
          {counts.expired === 0 && counts.expiringSoon === 0 && counts.active > 0 ? (
            <span className="text-sm text-gray-500">All permits are current</span>
          ) : null}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size="md" />
        </div>
      ) : permits.length === 0 ? (
        <EmptyState
          icon={<ShieldIcon />}
          title="No permits yet"
          description="Add building permits and government approvals to track them."
          action={canManage ? { label: "Add permit", onClick: () => setCreateOpen(true) } : undefined}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {needsAttention.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                Needs attention
                <Badge tone="neutral">{needsAttention.length}</Badge>
              </h3>
              <div className="flex flex-col gap-3">
                {needsAttention.map((p) => (
                  <PermitCard key={p.id} permit={p} canManage={canManage} onEdit={setEditPermit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          )}

          {active.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                Active
                <Badge tone="neutral">{active.length}</Badge>
              </h3>
              <div className="flex flex-col gap-3">
                {active.map((p) => (
                  <PermitCard key={p.id} permit={p} canManage={canManage} onEdit={setEditPermit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          )}

          {other.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                Other
                <Badge tone="neutral">{other.length}</Badge>
              </h3>
              <div className="flex flex-col gap-3">
                {other.map((p) => (
                  <PermitCard key={p.id} permit={p} canManage={canManage} onEdit={setEditPermit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {createOpen && (
        <UpsertPermitDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          mode="create"
          documents={documents}
          onSubmit={handleCreate}
          isSubmitting={createPermit.isPending}
          error={createPermit.error ? errorMessage(createPermit.error) : null}
        />
      )}

      {editPermit && (
        <UpsertPermitDialog
          open={Boolean(editPermit)}
          onOpenChange={(o) => !o && setEditPermit(null)}
          mode="edit"
          documents={documents}
          initial={editPermit}
          onSubmit={handleEdit}
          isSubmitting={updatePermit.isPending}
          error={updatePermit.error ? errorMessage(updatePermit.error) : null}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete permit"
        description="Are you sure you want to delete this permit? This action cannot be undone."
        variant="danger"
        confirmLabel="Delete"
        loading={deletePermit.isPending}
        onConfirm={() => deleteId && deletePermit.mutate({ projectId: project.id, permitId: deleteId }, { onSuccess: () => setDeleteId(null) })}
      />
    </div>
  );
}
