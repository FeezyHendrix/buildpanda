import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { formatDays, shortDate, type GanttRow } from "@buildpanda/gantt/react";
import { Badge } from "@/components/atoms/badge";
import { isActivityRow } from "./schedule-gantt-data";

interface Group {
  head: GanttRow | null;
  items: GanttRow[];
}

/** Top-level rows become headings; everything under one is listed flat beneath it, in plan order. */
function groups(rows: GanttRow[]): Group[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const topOf = (row: GanttRow): GanttRow => {
    let at = row;
    while (at.parentId && byId.has(at.parentId)) at = byId.get(at.parentId)!;
    return at;
  };
  const out = new Map<string, Group>();
  const loose: Group = { head: null, items: [] };
  for (const row of rows) {
    const top = topOf(row);
    if (top.id === row.id && (row.kind === "summary" || row.kind === "group")) {
      if (!out.has(row.id)) out.set(row.id, { head: row, items: [] });
      continue;
    }
    if (row.kind === "summary" || row.kind === "group") continue;
    if (top.id === row.id) loose.items.push(row);
    else (out.get(top.id) ?? out.set(top.id, { head: top, items: [] }).get(top.id)!).items.push(row);
  }
  return [...out.values(), ...(loose.items.length > 0 ? [loose] : [])].filter((g) => g.items.length > 0);
}

function dates(row: GanttRow): string {
  return row.kind === "milestone" ? shortDate(row.start) : `${shortDate(row.start)} to ${shortDate(row.finish)}`;
}

function TaskItem({ row, why, onOpen }: { row: GanttRow; why: string | null; onOpen(): void }) {
  // The reason line already says when a pin holds the task; flag only what needs action.
  const flag = row.indicators?.find((i) => i.tone === "danger") ?? row.indicators?.find((i) => i.tone === "warning");
  const body = (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-base font-medium text-black-500">{row.name}</span>
          {row.progress ? <span className="shrink-0 text-sm tabular-nums text-grey-450">{row.progress}%</span> : null}
        </div>
        <span className="text-sm text-grey-450">{dates(row)}</span>
        {why ? <span className="text-sm leading-snug text-black-500">{why}</span> : null}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {row.critical ? (
            <Badge tone="danger" dot>Drives the finish</Badge>
          ) : row.progress !== 100 && row.totalFloat !== null && row.totalFloat !== undefined && row.totalFloat > 0 ? (
            <Badge tone="neutral">Room to slip: {formatDays(row.totalFloat)}</Badge>
          ) : null}
          {flag ? <span className={flag.tone === "danger" ? "text-sm text-[#C72525]" : "text-sm text-grey-450"}>{flag.label}</span> : null}
        </div>
      </div>
      {isActivityRow(row.id) ? <ChevronRight className="mt-1 size-4 shrink-0 text-grey-450" strokeWidth={1.5} aria-hidden="true" /> : null}
    </>
  );
  if (!isActivityRow(row.id)) return <li className="flex gap-3 px-4 py-3">{body}</li>;
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full gap-3 px-4 py-3 text-left active:bg-[#F5F5F5]">
        {body}
      </button>
    </li>
  );
}

/**
 * The programme on a phone: a list by phase instead of a chart too narrow to
 * read. Each task gives its dates, why it starts then, and whether it drives
 * the finish; tapping it opens the activity.
 */
export function SchedulePhoneList({ rows, whyFor, onOpen, today }: { rows: GanttRow[]; whyFor(id: string): string | null; onOpen(id: string): void; today: string }) {
  const list = groups(rows);
  // Open on the first phase with work still running or to come, as the chart opens on today.
  const current = list.find((g) => g.items.some((r) => r.progress !== 100 && r.finish >= today));
  const anchor = useRef<HTMLElement>(null);
  useEffect(() => {
    anchor.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <div className="flex flex-col gap-4">
      {list.map((group) => (
        <section key={group.head?.id ?? "other"} ref={group === current && group !== list[0] ? anchor : undefined} className="scroll-mt-4 border-[0.5px] border-border bg-white">
          <header className="border-b border-[#EEEEEE] px-4 py-3">
            <h3 className="text-base font-semibold text-black-500">{group.head?.name ?? "Other work"}</h3>
            {group.head && group.head.kind !== "group" ? <p className="text-sm text-grey-450">{dates(group.head)}, {formatDays(group.head.duration)}</p> : null}
          </header>
          <ul className="divide-y divide-[#F3F3F3]">
            {group.items.map((row) => (
              <TaskItem key={row.id} row={row} why={whyFor(row.id)} onOpen={() => onOpen(row.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

SchedulePhoneList.displayName = "SchedulePhoneList";
