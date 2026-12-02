import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/atoms/badge";
import { SearchInput } from "@/components/atoms/search-input";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { PageHeader } from "@/components";
import { CreateButton } from "@/components/molecules/create-button";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import { NewTakeoffDrawer } from "@/components/molecules/measure/new-takeoff-drawer";
import type { TakeoffSummary } from "@/api/takeoffs";
import { useTakeoffAccess, useTakeoffs } from "@/hooks/use-takeoffs";
import { formatTimeAgo } from "@/lib/formatters";
import { TAKEOFF_AUDIENCE_META } from "@/lib/takeoff-meta";

type LinkFilter = "all" | "standalone" | "linked";

const LINK_FILTERS: readonly { value: LinkFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "standalone", label: "No proposal" },
  { value: "linked", label: "On a proposal" },
];

function matches(row: TakeoffSummary, query: string, filter: LinkFilter): boolean {
  if (filter === "standalone" && row.proposalId) return false;
  if (filter === "linked" && !row.proposalId) return false;
  const q = query.trim().toLowerCase();
  return q === "" || row.title.toLowerCase().includes(q) || (row.proposalTitle ?? "").toLowerCase().includes(q);
}

function TakeoffRow({ row }: { row: TakeoffSummary }) {
  const navigate = useNavigate();
  return (
    <TableRow onClick={() => navigate(`/measure/${row.id}`)}>
      <TableCell>
        {/* the link makes the row reachable by keyboard; the row click is the mouse shortcut */}
        <Link to={`/measure/${row.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">
          {row.title}
        </Link>
        <p className="text-caption-m text-ink-muted">{TAKEOFF_AUDIENCE_META[row.audience].short}</p>
      </TableCell>
      <TableCell align="right" className="tabular-nums text-ink-subtle">{row.drawingCount}</TableCell>
      <TableCell align="right" className="tabular-nums text-ink-subtle">{row.sessionCount}</TableCell>
      <TableCell>
        {row.proposalId ? (
          <Link to={`/sales/proposals/${row.proposalId}`} onClick={(e) => e.stopPropagation()} className="text-caption-l text-primary-600 hover:underline">
            {row.proposalTitle ?? "Proposal"}
          </Link>
        ) : (
          <Badge tone="neutral">No proposal</Badge>
        )}
      </TableCell>
      <TableCell className="text-caption-m text-ink-muted">{formatTimeAgo(row.updatedAt)}</TableCell>
    </TableRow>
  );
}

export default function MeasurePage() {
  const { canMeasure } = useTakeoffAccess();
  const { data: takeoffs = [], isPending, isError } = useTakeoffs();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LinkFilter>("all");
  const [creating, setCreating] = useState(false);

  const shown = takeoffs.filter((row) => matches(row, query, filter));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <PageHeader
        title="Take-offs"
        description="Upload a drawing and measure it. A take-off needs no proposal; link one later if the job goes ahead."
        actions={canMeasure ? <CreateButton onClick={() => setCreating(true)}>New take-off</CreateButton> : null}
      />

      {takeoffs.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full max-w-xs">
            <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or proposal" aria-label="Search take-offs" />
          </div>
          <FilterTabs items={LINK_FILTERS} value={filter} onChange={setFilter} ariaLabel="Filter take-offs by proposal link" />
          <p className="ml-auto text-caption-l text-ink-muted">
            {shown.length} of {takeoffs.length} take-off{takeoffs.length === 1 ? "" : "s"}
          </p>
        </div>
      ) : null}

      {isPending ? (
        <div className="flex justify-center py-20">
          <Spinner size="md" />
        </div>
      ) : isError ? (
        <EmptyState title="Could not load take-offs" description="Refresh the page to try again." />
      ) : takeoffs.length === 0 ? (
        <EmptyState
          title="No take-offs yet"
          description="A take-off holds your drawings and everything you measure on them. Start with a name and one drawing."
          action={canMeasure ? { label: "New take-off", onClick: () => setCreating(true) } : undefined}
        />
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12">
          <EmptyState variant="inline" title="Nothing matches these filters" description="Change the search or show every take-off." />
          <button
            type="button"
            className="text-caption-l font-medium text-primary-600 hover:underline"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-none border border-line">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell align="right">Drawings</TableHeaderCell>
                <TableHeaderCell align="right">Measured</TableHeaderCell>
                <TableHeaderCell>Proposal</TableHeaderCell>
                <TableHeaderCell>Updated</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {shown.map((row) => (
                <TakeoffRow key={row.id} row={row} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {canMeasure ? <NewTakeoffDrawer open={creating} onOpenChange={setCreating} /> : null}
    </div>
  );
}
