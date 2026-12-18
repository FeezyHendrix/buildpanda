import { useState } from "react";
import { Spinner } from "@/components/atoms/spinner";
import { Button } from "@/components/atoms/button";
import { Table, TableBody, TableHead, TableHeaderCell } from "@/components/atoms/table";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterPills } from "@/components/molecules/list-filter-bar";
import { useLeads } from "@/hooks/use-leads";
import { LEAD_STATUSES, type Lead, type LeadStatus } from "@/api/leads";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { Can } from "@/components/atoms/can";

import { statusLabel } from "./leads/lead-status-badge";
import { CreateLeadDrawer } from "./leads/create-lead-drawer";
import { LeadDetailDrawer } from "./leads/lead-detail-drawer";
import { LeadRow } from "./leads/lead-row";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  ...LEAD_STATUSES.map((status) => ({ value: status, label: statusLabel(status) })),
] as const;

export default function LeadsPage() {
  const [statusFilter, setStatusFilter] = useState<LeadStatus | "">("");
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeLead, setActiveLead] = useState<Lead | null>(null);

  const { data, isLoading, isError } = useLeads({
    status: statusFilter || undefined,
    limit: DEFAULT_PAGE_SIZE,
    offset,
  });

  const total = data?.total ?? 0;
  const leads = data?.rows ?? [];
  const hasNext = offset + DEFAULT_PAGE_SIZE < total;
  const hasPrev = offset > 0;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-body-l font-semibold text-ink">Enquiries</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Requests to price a job. Open an estimate for the ones you want to look at.
          </p>
        </div>
        <Can do="create" on="leads">
          <Button onClick={() => setCreateOpen(true)}>+ New enquiry</Button>
        </Can>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterPills
          items={STATUS_FILTERS}
          value={statusFilter}
          onChange={(status) => {
            setStatusFilter(status);
            setOffset(0);
          }}
          ariaLabel="Filter enquiries by status"
        />

        {total > 0 && (
          <span className="text-sm text-gray-400">
            {total} lead{total !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {isLoading && !data ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="md" />
        </div>
      ) : isError ? (
        <EmptyState
          title="The enquiries did not load"
          description="Something went wrong. Please refresh and try again."
        />
      ) : leads.length === 0 ? (
        <EmptyState
          title="No enquiries yet"
          description={
            statusFilter
              ? "No enquiry has this status."
              : "Enquiries from your consultation form appear here. You can also add one by hand."
          }
        />
      ) : (
        <>
          <div className="overflow-hidden border border-line">
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Enquiry</TableHeaderCell>
                  <TableHeaderCell>Location</TableHeaderCell>
                  <TableHeaderCell>Project</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell>Received</TableHeaderCell>
                  <TableHeaderCell className="w-32">Update</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {leads.map((lead) => (
                  <LeadRow key={lead.id} lead={lead} onOpen={setActiveLead} />
                ))}
              </TableBody>
            </Table>
          </div>

          {(hasPrev || hasNext) && (
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasPrev}
                onClick={() => setOffset(offset - DEFAULT_PAGE_SIZE)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasNext}
                onClick={() => setOffset(offset + DEFAULT_PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <Can do="create" on="leads">
        <CreateLeadDrawer open={createOpen} onOpenChange={setCreateOpen} />
      </Can>
      <LeadDetailDrawer lead={activeLead} onClose={() => setActiveLead(null)} />
    </div>
  );
}
