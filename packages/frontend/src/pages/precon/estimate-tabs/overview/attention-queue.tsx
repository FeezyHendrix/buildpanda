import { ArrowRight, CircleAlert, CircleCheck, CircleDot, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import type { AttentionItem, AttentionSeverity } from "@/api/tenders";
import { WORKSPACE_TAB_LABEL, type WorkspaceTabId } from "../../workspace/tabs";
import { attentionCopy, type AttentionCopy } from "./attention-copy";

// Shape and word carry the severity as well as colour.
const SEVERITY: Record<AttentionSeverity, { label: string; tone: BadgeTone; Icon: LucideIcon }> = {
  blocker: { label: "Blocker", tone: "danger", Icon: CircleAlert },
  warning: { label: "Needs review", tone: "warning", Icon: TriangleAlert },
  info: { label: "Next step", tone: "info", Icon: CircleDot },
};

const HOLDS = { pricing: "Holds pricing", issue: "Holds the proposal" } as const;
// an item dealt with on the Overview itself names the panel, not the tab the person is already on
const PANEL_LABEL = { decision: "Decision", basis: "Basis" } as const;

function summary(items: AttentionItem[]): string {
  const blockers = items.filter((i) => i.severity === "blocker").length;
  const reviews = items.filter((i) => i.severity === "warning").length;
  const parts = [
    blockers ? `${blockers} blocker${blockers === 1 ? "" : "s"}` : null,
    reviews ? `${reviews} to review` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Nothing is held up";
}

interface AttentionQueueProps {
  items: AttentionItem[];
  /** Go to where the item is dealt with: another tab, or a part of this page. */
  onAct(copy: AttentionCopy): void;
}

/**
 * What this estimate needs from a person, worst first. Each row names the
 * thing affected, what it holds up, where it is dealt with and one action.
 */
export function AttentionQueue({ items, onAct }: AttentionQueueProps) {
  return (
    <section aria-labelledby="attention-heading" className="border border-line">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-6">
        <h2 id="attention-heading" className="text-caption-l font-semibold text-ink">Needs attention</h2>
        {items.length > 0 ? <p className="text-caption-m text-ink-muted">{summary(items)}</p> : null}
      </header>
      {items.length === 0 ? (
        <div className="flex items-start gap-3 px-4 py-6 sm:px-6">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-[#008236]" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="text-caption-l font-medium text-ink">Nothing needs you on this estimate</p>
            <p className="mt-0.5 text-caption-m text-ink-muted">Checked: the decision, the deadline, the documents, the take-offs, the bill and the proposal.</p>
          </div>
        </div>
      ) : (
        // A list, not a table: on a narrow screen each item stacks (status, what, action) instead of crushing into columns.
        <ul className="divide-y divide-line-hair">
          {items.map((item, index) => {
            const copy = attentionCopy(item);
            const severity = SEVERITY[item.severity];
            const where = copy.focus ? PANEL_LABEL[copy.focus] : WORKSPACE_TAB_LABEL[copy.tab as WorkspaceTabId];
            return (
              <li
                key={item.key}
                className="grid grid-cols-1 items-start gap-x-4 gap-y-2 px-4 py-3 sm:px-6 md:grid-cols-[9rem_minmax(0,1fr)_auto] lg:grid-cols-[9rem_minmax(0,1fr)_6rem_auto]"
              >
                <div>
                  <Badge tone={severity.tone}>
                    <severity.Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {severity.label}
                  </Badge>
                </div>
                <div className="min-w-0">
                  <p className="text-caption-l font-medium text-ink">{copy.title}</p>
                  <p className="mt-0.5 text-caption-m text-ink-muted">
                    {copy.detail}
                    {item.blocks ? <span className="font-medium text-ink-subtle"> {HOLDS[item.blocks]}.</span> : null}
                  </p>
                </div>
                <p className="hidden pt-0.5 text-caption-m text-ink-muted lg:block">
                  <span className="sr-only">Dealt with in </span>
                  {where}
                </p>
                <div className="md:justify-self-end">
                  <Button size="sm" variant={index === 0 ? "primary" : "outline"} onClick={() => onAct(copy)} className="group/act whitespace-nowrap">
                    {copy.action}
                    <ArrowRight
                      className="size-3.5 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/act:translate-x-0.5 motion-reduce:transition-none"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
AttentionQueue.displayName = "AttentionQueue";
