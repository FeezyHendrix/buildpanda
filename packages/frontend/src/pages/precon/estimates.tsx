import { useDeferredValue, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { Can } from "@/components/atoms/can";
import { SearchInput } from "@/components/atoms/search-input";
import { Spinner } from "@/components/atoms/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { PageHeader } from "@/components";
import { CreateButton } from "@/components/molecules/create-button";
import { EmptyState } from "@/components/molecules/empty-state";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import type { ProposalListItem } from "@/api/proposals";
import { ESTIMATE_VIEWS, type EstimateView } from "@/api/tenders";
import { useEstimates } from "@/hooks/use-tender";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { formatWholeCurrency } from "@/lib/formatters";
import { dueState, estimateStage, ESTIMATE_VIEW_LABEL } from "@/lib/tender-meta";
import { cn } from "@/lib/utils";
import { NewEstimateDrawer, type EstimatePrefill } from "./estimates/new-estimate-drawer";

const PREFILL_KEYS = ["leadId", "title", "clientName", "clientEmail", "clientPhone", "location", "brief", "templateId"] as const;
const DUE_TONE = { calm: "text-ink-muted", soon: "text-[#BB4D00]", overdue: "text-[#C10007]" } as const;
// a deadline matters while the price is still being worked on
const STILL_PRICING = new Set(["New", "Preparing", "Revising", "UnderReview"]);

function DueCell({ row }: { row: ProposalListItem }) {
  if (!row.dueAt) return <span className="text-ink-muted">Not set</span>;
  const due = dueState(row.dueAt, row.dueTimezone);
  const live = STILL_PRICING.has(row.status) && row.bidDecision !== "hold" && row.bidDecision !== "decline";
  return (
    <>
      <p className="tabular-nums text-ink">{due.label}</p>
      {live ? <p className={cn("text-xs font-medium", DUE_TONE[due.tone])}>{due.relative}</p> : null}
    </>
  );
}

function DueInline({ row }: { row: ProposalListItem }) {
  if (!row.dueAt) return null;
  const due = dueState(row.dueAt, row.dueTimezone);
  const live = STILL_PRICING.has(row.status) && row.bidDecision !== "hold" && row.bidDecision !== "decline";
  return (
    <span className={cn("tabular-nums", live ? DUE_TONE[due.tone] : "text-ink-muted")}>
      Due {due.label}
      {live ? ` (${due.relative})` : ""}
    </span>
  );
}

function EstimateRow({ row }: { row: ProposalListItem }) {
  const navigate = useNavigate();
  const stage = estimateStage(row);
  return (
    <TableRow onClick={() => navigate(`/precon/estimates/${row.id}`)} className="group">
      <TableCell>
        {/* the title is the real link, so the row can be opened from the keyboard */}
        <Link
          to={`/precon/estimates/${row.id}`}
          onClick={(event) => event.stopPropagation()}
          className="font-medium text-ink outline-none hover:underline focus-visible:underline"
        >
          {row.title}
        </Link>
        <p className="text-xs text-ink-muted">
          <span className="tabular-nums">{row.numberLabel}</span> · {row.clientName}
          {row.location ? ` · ${row.location}` : ""}
        </p>
        {/* a narrow screen has no room for a deadline column, so the deadline rides with the job */}
        {row.dueAt ? (
          <p className="mt-0.5 text-xs md:hidden">
            <DueInline row={row} />
          </p>
        ) : null}
      </TableCell>
      <TableCell className="max-md:w-px">
        <Badge tone={stage.tone} dot className="whitespace-nowrap">{stage.label}</Badge>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <DueCell row={row} />
      </TableCell>
      <TableCell className="hidden text-ink-subtle lg:table-cell">{row.ownerName ?? <span className="text-ink-muted">Unassigned</span>}</TableCell>
      <TableCell align="right" className="hidden tabular-nums sm:table-cell">
        {row.estimateTotal != null && row.estimateTotal > 0 ? formatWholeCurrency(row.estimateTotal, row.currency) : <span className="text-ink-muted">Not priced</span>}
      </TableCell>
      <TableCell align="right" className="hidden w-10 pl-0 md:table-cell">
        {/* the row is the link; the chevron only shows where a click goes */}
        <ChevronRight
          aria-hidden="true"
          strokeWidth={1.75}
          className="ml-auto size-4 -translate-x-1 text-ink-muted opacity-0 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none"
        />
      </TableCell>
    </TableRow>
  );
}

/**
 * Every estimate the company is working on, soonest deadline first. The view
 * tabs follow the work: decide whether to pursue it, price it, wait for the
 * client, then win or close it.
 */
export default function EstimatesPage() {
  const [view, setView] = useState<EstimateView>("all");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const q = useDeferredValue(search.trim());

  // An enquiry or a template can open this page with the new estimate already filled in.
  const hasPrefill = Boolean(searchParams.get("clientName") || searchParams.get("leadId") || searchParams.get("templateId"));
  const prefill: EstimatePrefill = Object.fromEntries(PREFILL_KEYS.map((key) => [key, searchParams.get(key) ?? undefined]));
  useEffect(() => {
    if (hasPrefill) setDrawerOpen(true);
  }, [hasPrefill]);

  function handleDrawerOpenChange(open: boolean) {
    setDrawerOpen(open);
    if (!open && hasPrefill) {
      const next = new URLSearchParams(searchParams);
      PREFILL_KEYS.forEach((key) => next.delete(key));
      setSearchParams(next, { replace: true });
    }
  }

  const { data, isPending, isError, isPlaceholderData } = useEstimates({ view, q, limit: DEFAULT_PAGE_SIZE, offset });
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const counts = data?.viewCounts;
  const filtered = view !== "all" || q.length > 0;

  function clearFilters() {
    setView("all");
    setSearch("");
    setOffset(0);
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHeader
        title="Estimates"
        description="Each job you are pricing, from the first enquiry to the client's answer."
        actions={
          <Can do="create" on="proposals">
            <CreateButton onClick={() => setDrawerOpen(true)}>New estimate</CreateButton>
          </Can>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-xs">
          <SearchInput
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
            placeholder="Search by job, client or site"
            aria-label="Search estimates"
          />
        </div>
        <FilterTabs
          items={ESTIMATE_VIEWS.map((value) => ({ value, label: ESTIMATE_VIEW_LABEL[value], count: counts?.[value] }))}
          value={view}
          onChange={(next) => {
            setView(next);
            setOffset(0);
          }}
          ariaLabel="Show estimates by stage"
        />
        {data ? (
          <p className="ml-auto text-sm tabular-nums text-ink-muted">
            {rows.length === total ? `${total} estimate${total === 1 ? "" : "s"}` : `${offset + 1} to ${offset + rows.length} of ${total}`}
          </p>
        ) : null}
      </div>

      {isPending ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="md" />
        </div>
      ) : isError ? (
        <EmptyState title="The estimates did not load" description="Check your connection, then reload the page." />
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            title="Nothing matches"
            description="No estimate fits this search and stage."
            action={{ label: "Clear filters", onClick: clearFilters }}
          />
        ) : (
          <EmptyState
            title="No estimates yet"
            description="Open an estimate for a job you have been asked to price. Add its drawings, measure them, price the bill and send the client a proposal."
            action={{ label: "New estimate", onClick: () => setDrawerOpen(true) }}
          />
        )
      ) : (
        <>
          <div className={cn("overflow-hidden border border-line transition-opacity duration-150", isPlaceholderData && "opacity-60")}>
            <Table className="max-md:[&_td]:px-3 max-md:[&_th]:px-3">
              <TableHead>
                <tr>
                  <TableHeaderCell>Job</TableHeaderCell>
                  <TableHeaderCell>Stage</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">Price due</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">Estimator</TableHeaderCell>
                  <TableHeaderCell align="right" className="hidden sm:table-cell">Client price</TableHeaderCell>
                  <TableHeaderCell className="hidden w-10 pl-0 md:table-cell">
                    <span className="sr-only">Open</span>
                  </TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <EstimateRow key={row.id} row={row} />
                ))}
              </TableBody>
            </Table>
          </div>

          {total > DEFAULT_PAGE_SIZE ? (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOffset(Math.max(0, offset - DEFAULT_PAGE_SIZE))} disabled={offset === 0}>
                Previous
              </Button>
              <Button variant="secondary" onClick={() => setOffset(offset + DEFAULT_PAGE_SIZE)} disabled={offset + DEFAULT_PAGE_SIZE >= total}>
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Can do="create" on="proposals">
        <NewEstimateDrawer open={drawerOpen} onOpenChange={handleDrawerOpenChange} prefill={prefill} />
      </Can>
    </div>
  );
}
