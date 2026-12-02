import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Table, TableBody, TableCell, TableRow } from "@/components/atoms/table";
import type { ProposalListItem, ProposalStatus } from "@/api/proposals";
import type { LeadStatus } from "@/api/leads";
import { formatWholeCurrency } from "@/lib/formatters";
import { PROPOSAL_STATUS_LABEL, PROPOSAL_STATUS_TONE } from "@/lib/project-meta";
import { cn } from "@/lib/utils";

const CURRENCY = "NGN";

interface Figure {
  label: string;
  value: string;
  note: string;
}

type AttentionTone = "danger" | "warning" | "info";

interface AttentionItem {
  id: string;
  to: string;
  tone: AttentionTone;
  text: string;
}

/** One shell for every dashboard panel: a titled strip over the body, as the shared MetricCard has. */
function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex h-full flex-col border border-line bg-white", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-1.5">
        <h2 className="text-caption-l font-semibold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A count that recedes at zero, so the stages that hold work stand out. */
function Count({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "w-6 shrink-0 text-right text-caption-l tabular-nums",
        value === 0 ? "text-ink-muted" : "font-semibold text-ink",
      )}
    >
      {value}
    </span>
  );
}

function Bar({ share, strong }: { share: number; strong?: boolean }) {
  return (
    <div className="h-2 min-w-8 flex-1 bg-grey-50" aria-hidden="true">
      <div
        className={cn("h-full", strong ? "bg-primary-500" : "bg-grey-300")}
        style={{ width: `${share}%` }}
      />
    </div>
  );
}

const ATTENTION_DOT: Record<AttentionTone, string> = {
  danger: "bg-error-400",
  warning: "bg-warning-400",
  info: "bg-primary-500",
};

// Colour alone does not say how urgent an item is; a screen reader gets the word.
const ATTENTION_LABEL: Record<AttentionTone, string> = {
  danger: "Overdue",
  warning: "Due soon",
  info: "Ready",
};

export function AttentionPanel({ items }: { items: AttentionItem[] }) {
  return (
    <Panel title="Needs attention">
      {items.length === 0 ? (
        <p className="flex flex-1 items-center justify-center px-4 py-8 text-center text-caption-m text-ink-muted">
          Nothing needs attention. You're all caught up.
        </p>
      ) : (
        <ul className="flex flex-col py-1.5">
          {items.map((item) => (
            <li key={`${item.tone}-${item.id}`}>
              <Link
                to={item.to}
                className="flex items-start gap-2.5 px-4 py-2 text-caption-l text-ink-subtle outline-none transition-colors hover:bg-grey-50 hover:text-ink focus-visible:bg-grey-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
              >
                <span
                  aria-hidden="true"
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", ATTENTION_DOT[item.tone])}
                />
                <span>
                  <span className="sr-only">{ATTENTION_LABEL[item.tone]}: </span>
                  {item.text}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function LeadsPanel({
  rows,
  total,
}: {
  rows: { status: LeadStatus; label: string; tone: BadgeTone; count: number }[];
  total: number;
}) {
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Panel
      title="Leads by status"
      aside={<span className="text-caption-m tabular-nums text-ink-muted">{total} total</span>}
    >
      <ul className="flex flex-col gap-3 px-4 py-4">
        {rows.map((row) => (
          <li key={row.status} className="flex items-center gap-3">
            <div className="w-32 shrink-0">
              <Badge tone={row.tone}>{row.label}</Badge>
            </div>
            <Bar share={Math.round((row.count / maxCount) * 100)} />
            <Count value={row.count} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** The four figures as one band with hairline dividers, not four boxes. */
export function FigureStrip({ figures }: { figures: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 border border-line bg-white lg:grid-cols-4">
      {figures.map((f, i) => (
        <div
          key={f.label}
          className={cn(
            "px-4 py-3",
            i % 2 === 1 && "border-l border-line",
            i >= 2 && "border-t border-line lg:border-t-0",
            i === 2 && "lg:border-l",
          )}
        >
          <dt className="text-caption-m font-medium text-ink-muted">{f.label}</dt>
          <dd className="mt-1 text-2xl font-medium tabular-nums text-ink">{f.value}</dd>
          <dd className="text-caption-m text-ink-muted">{f.note}</dd>
        </div>
      ))}
    </dl>
  );
}

const TABLE_ROWS = 8;

function chipClass(active: boolean) {
  return cn(
    "flex items-center gap-2 border px-2.5 py-1.5 text-caption-m font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary-500/40",
    active
      ? "border-primary-500 bg-primary-50 text-primary-500"
      : "border-line bg-white text-ink-subtle hover:bg-grey-50",
  );
}

/** The open proposals, newest first. The pipeline stages are the filter. */
export function OpenProposals({
  stages,
  proposals,
  action,
}: {
  stages: { status: ProposalStatus; count: number; value: number }[];
  proposals: ProposalListItem[];
  /** The create action, shown in the panel's title strip. */
  action?: ReactNode;
}) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<ProposalStatus | "all">("all");
  const open = proposals
    .filter((p) => stages.some((stage) => stage.status === p.status))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const rows = status === "all" ? open : open.filter((p) => p.status === status);
  const maxCount = Math.max(1, ...stages.map((stage) => stage.count));
  const stageValue = status === "all" ? 0 : (stages.find((stage) => stage.status === status)?.value ?? 0);

  return (
    <Panel
      title="Open proposals"
      aside={
        <div className="flex items-center gap-4">
          <Link
            to="/sales/proposals"
            className="text-caption-m font-medium text-primary-500 outline-none hover:underline focus-visible:underline"
          >
            View all
          </Link>
          {action}
        </div>
      }
    >
      <div
        role="group"
        aria-label="Filter by status"
        className="flex flex-wrap gap-2 border-b border-line-hair px-4 py-3"
      >
        <button type="button" aria-pressed={status === "all"} onClick={() => setStatus("all")} className={chipClass(status === "all")}>
          All <span className="tabular-nums">{open.length}</span>
        </button>
        {stages.map((stage) => {
          const active = status === stage.status;
          return (
            <button
              key={stage.status}
              type="button"
              aria-pressed={active}
              onClick={() => setStatus(stage.status)}
              className={chipClass(active)}
            >
              {PROPOSAL_STATUS_LABEL[stage.status] ?? stage.status}
              <span className={cn("tabular-nums", stage.count === 0 && !active && "text-ink-muted")}>{stage.count}</span>
              <span aria-hidden="true" className="hidden h-1 w-8 bg-grey-100 sm:block">
                <span
                  className="block h-full bg-primary-500"
                  style={{ width: `${Math.round((stage.count / maxCount) * 100)}%` }}
                />
              </span>
            </button>
          );
        })}
      </div>
      {rows.length === 0 ? (
        <p className="flex flex-1 items-center justify-center px-4 py-10 text-center text-caption-m text-ink-muted">
          {open.length === 0 ? "No open proposals yet." : "No proposals at this stage."}
        </p>
      ) : (
        <Table>
          <TableBody>
            {rows.slice(0, TABLE_ROWS).map((row) => (
              <TableRow key={row.id} onClick={() => navigate(`/sales/proposals/${row.id}`)}>
                <TableCell className="w-px whitespace-nowrap pl-4 pr-2">
                  <span className="font-mono text-caption-m font-medium tabular-nums text-ink-muted">
                    {row.numberLabel}
                  </span>
                </TableCell>
                <TableCell className="px-2">
                  <p className="font-medium text-ink">{row.title}</p>
                  <p className="text-caption-m text-ink-muted">{row.clientName}</p>
                </TableCell>
                <TableCell className="w-px whitespace-nowrap px-2">
                  <Badge tone={PROPOSAL_STATUS_TONE[row.status] ?? "neutral"}>
                    {PROPOSAL_STATUS_LABEL[row.status] ?? row.status}
                  </Badge>
                </TableCell>
                <TableCell align="right" className="w-px whitespace-nowrap pl-2 pr-4 tabular-nums">
                  {row.estimateTotal != null ? (
                    formatWholeCurrency(row.estimateTotal, row.currency)
                  ) : (
                    <span className="text-caption-m text-ink-muted">No estimate yet</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {rows.length > TABLE_ROWS || stageValue > 0 ? (
        <p className="mt-auto flex justify-between gap-3 border-t border-line-hair px-4 py-2.5 text-caption-m text-ink-muted">
          <span>{rows.length > TABLE_ROWS ? `Showing ${TABLE_ROWS} of ${rows.length}` : null}</span>
          {stageValue > 0 ? (
            <span className="tabular-nums">Stage value {formatWholeCurrency(stageValue, CURRENCY)}</span>
          ) : null}
        </p>
      ) : null}
    </Panel>
  );
}

Panel.displayName = "Panel";
Count.displayName = "Count";
Bar.displayName = "Bar";
FigureStrip.displayName = "FigureStrip";
OpenProposals.displayName = "OpenProposals";
AttentionPanel.displayName = "AttentionPanel";
LeadsPanel.displayName = "LeadsPanel";

export type { AttentionItem, AttentionTone, Figure };
