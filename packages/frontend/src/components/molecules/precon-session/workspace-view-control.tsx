import { Columns2, List, Rows3, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "./workspace-mode";

/** What sits beside the drawing: the working list, or the schedule. */
export type Companion = "list" | "schedule";

type ViewKey = "list" | "schedule" | "workbook" | "split";

const VIEWS: Readonly<Record<ViewKey, { label: string; title: string; Icon: typeof List; mode: WorkspaceMode; companion?: Companion }>> = {
  list: { label: "List", title: "The drawing with your measurements beside it", Icon: List, mode: "drawings", companion: "list" },
  schedule: { label: "Schedule", title: "The drawing with a grouped, priced table beside it", Icon: Rows3, mode: "drawings", companion: "schedule" },
  workbook: { label: "Workbook", title: "The bill as a spreadsheet", Icon: Table2, mode: "workbook" },
  split: { label: "Split", title: "The drawing and the spreadsheet side by side", Icon: Columns2, mode: "split" },
};

interface Props {
  mode: WorkspaceMode;
  companion: Companion;
  /** False on the Programme and Results steps: the switch is offered, but no view is the current one. */
  current?: boolean;
  onChange: (mode: WorkspaceMode, companion: Companion) => void;
}

/**
 * One switch for what the workspace shows. It replaces two side-by-side
 * controls that each changed a different half of the screen.
 */
export function WorkspaceViewControl({ mode, companion, current = true, onChange }: Props) {
  // Every audience can reach the spreadsheet; a plain take-off still opens on the drawing.
  const keys: ViewKey[] = ["list", "schedule", "workbook", "split"];
  const active: ViewKey | null = !current ? null : mode === "workbook" ? "workbook" : mode === "split" ? "split" : companion;
  return (
    <div role="group" aria-label="View" className="inline-flex shrink-0 items-center gap-0.5 rounded-none bg-surface-alt p-0.5">
      {keys.map((key) => {
        const { label, Icon } = VIEWS[key];
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active === key}
            aria-description={VIEWS[key].title}
            onClick={() => onChange(VIEWS[key].mode, VIEWS[key].companion ?? companion)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-none px-2.5 text-caption-m font-semibold outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10",
              active === key ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
WorkspaceViewControl.displayName = "WorkspaceViewControl";
