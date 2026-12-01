import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Diamond, IndentDecrease, IndentIncrease, Plus, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { cn } from "@/lib/utils";
import type { PreconProgrammeTask, PreconRowStatus, ProgrammeDependency, UpdateProgrammeTaskInput } from "@/api/precon";
import { ProgrammePredecessorEditor, TASK_FORM_GRID } from "./programme-predecessor-editor";
import { INPUT_SM_CLASS } from "@/components/atoms/input";
import { useMeasureProfile } from "@/lib/measure-profile";

const STATUS_META: Record<PreconRowStatus, { label: string; tone: BadgeTone; mark: string }> = {
  ai_generated: { label: "AI draft", tone: "info", mark: "◇" },
  needs_review: { label: "Needs review", tone: "warning", mark: "▲" },
  verified: { label: "Verified", tone: "success", mark: "✓" },
  rejected: { label: "Rejected", tone: "danger", mark: "✕" },
};

const PLAIN_STATUS_LABEL: Record<PreconRowStatus, string> = { ai_generated: "Draft", needs_review: "Check this", verified: "Checked", rejected: "Removed" };

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });
const formatDay = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dayMonth.format(date);
};

const INDENT: Record<number, string> = { 1: "pl-2", 2: "pl-7", 3: "pl-12", 4: "pl-16", 5: "pl-20" };
const inputClass = INPUT_SM_CLASS;

export interface TaskRowActions {
  update: (taskId: string, input: Omit<UpdateProgrammeTaskInput, "version">, version: number) => void;
  verify: (task: PreconProgrammeTask) => void;
  reject: (task: PreconProgrammeTask) => void;
  remove: (task: PreconProgrammeTask) => void;
  addBelow: (task: PreconProgrammeTask) => void;
  busy: boolean;
  editable: boolean;
}

interface Props {
  task: PreconProgrammeTask;
  tasks: PreconProgrammeTask[];
  index: number;
  isParent: boolean;
  selected: boolean;
  onSelect: (taskId: string) => void;
  actions: TaskRowActions;
}

export function ProgrammeTaskRow({ task, tasks, index, isParent, selected, onSelect, actions }: Props) {
  const { plain } = useMeasureProfile();
  const [open, setOpen] = useState(false);
  const status = STATUS_META[task.status];
  const canEdit = actions.editable && !actions.busy;
  const patch = (input: Omit<UpdateProgrammeTaskInput, "version">) => actions.update(task.id, input, task.version);

  const commitText = (field: "name" | "basis") => (e: React.FocusEvent<HTMLInputElement>) => {
    const next = e.target.value.trim();
    if (field === "name" && (!next || next === task.name)) return;
    if (field === "basis" && next === (task.basis ?? "")) return;
    patch({ [field]: next });
  };

  const commitDuration = (e: React.FocusEvent<HTMLInputElement>) => {
    const value = Number(e.target.value);
    if (!Number.isFinite(value) || value < 0 || value === task.durationDays) return;
    patch({ durationDays: Math.round(value) });
  };

  const fieldLabel = "block text-caption-m font-medium text-ink-subtle";
  const toggle = () => {
    onSelect(task.id);
    setOpen((v) => !v);
  };

  return (
    <li
      className={cn(
        "border-b border-line-hair last:border-b-0",
        selected && !open && "bg-primary-50/60",
        task.status === "rejected" && "opacity-60",
      )}
    >
      {/* The whole row opens the task; the chevron only shows which way it is. */}
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={cn(
          "grid w-full grid-cols-[1fr_72px_120px_64px_112px] items-center gap-2 py-2 pr-2 text-left text-caption-l outline-none transition-colors",
          "hover:bg-grey-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40",
          open && "bg-grey-50",
          INDENT[task.outlineLevel] ?? "pl-20",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
              open && "rotate-90",
            )}
          />
          {task.isMilestone ? <Diamond aria-label="Milestone" className="size-3 shrink-0 fill-warning-400 text-warning-400" /> : null}
          <span className={cn("truncate", isParent || task.isMilestone ? "font-semibold text-ink" : "text-ink", task.status === "rejected" && "line-through")}>
            {task.name}
          </span>
          {task.origin !== "ai" ? (
            <span className="shrink-0 bg-grey-100 px-1.5 py-0.5 text-caption-s font-medium text-ink-muted">
              {task.origin === "prompt" ? "Prompted" : "Edited"}
            </span>
          ) : null}
        </span>
        <span className="text-right text-caption-m tabular-nums text-ink-subtle">{task.isMilestone ? "" : `${task.durationDays} d`}</span>
        <span className="text-right text-caption-m tabular-nums text-ink-muted">
          {formatDay(task.startAt) === formatDay(task.finishAt) ? formatDay(task.startAt) : `${formatDay(task.startAt)} to ${formatDay(task.finishAt)}`}
        </span>
        <span className="text-right text-caption-m tabular-nums">
          {task.isCritical ? (
            <span className={plain ? "text-ink-muted" : "font-semibold text-error-500"} title={plain ? "A delay to this task delays the finish date" : undefined}>{plain ? "none" : "critical"}</span>
          ) : task.totalFloatDays === null ? (
            ""
          ) : (
            <span className="text-ink-muted">{task.totalFloatDays} d{plain ? "" : " float"}</span>
          )}
        </span>
        <span className="text-right">
          <Badge tone={status.tone}>
            <span aria-hidden="true">{status.mark}</span>
            {plain ? PLAIN_STATUS_LABEL[task.status] : status.label}
          </Badge>
        </span>
      </button>

      {open ? (
        // One move for the whole editor: it grows from the row it belongs to,
        // and the rows below travel with it. The fields inside do not animate.
        <div className="grid grid-rows-[1fr] bg-grey-50 transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:grid-rows-[0fr] starting:opacity-0 motion-reduce:transition-none">
          <div className="min-h-0 overflow-hidden">
            <div className={cn("border-t border-line-hair py-4 pr-4", INDENT[task.outlineLevel] ?? "pl-20")}>
            {/* Set under the task's name, not under its chevron, and held to a readable width. */}
            <div className="ml-[1.375rem] flex max-w-3xl flex-col gap-4">
              <div className={cn(TASK_FORM_GRID, "gap-y-3")}>
                <label className={cn(fieldLabel, "sm:col-span-2")}>
                  Task name
                  <input className={inputClass + " mt-1"} defaultValue={task.name} disabled={!canEdit} onBlur={commitText("name")} />
                </label>
                <label className={cn(fieldLabel, "sm:col-span-2")}>
                  {plain ? "Working days" : "Duration (days)"}
                  <input
                    className={inputClass + " mt-1 text-right tabular-nums"}
                    inputMode="numeric"
                    defaultValue={task.durationDays}
                    disabled={!canEdit || task.isMilestone}
                    onBlur={commitDuration}
                  />
                </label>
                <label className={cn(fieldLabel, "sm:col-span-4")}>
                  {plain ? "Why this long" : "Basis for the duration"}
                  <input className={inputClass + " mt-1"} defaultValue={task.basis ?? ""} disabled={!canEdit} placeholder="e.g. 186 m² of blockwork at 12 m²/day, two gangs" onBlur={commitText("basis")} />
                </label>
                <label className="flex items-center gap-2 text-caption-l text-ink sm:col-span-4">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary-500"
                    checked={task.isMilestone}
                    disabled={!canEdit}
                    onChange={(e) => patch({ isMilestone: e.target.checked })}
                  />
                  {plain ? "This is a key date, not a piece of work" : "Milestone (a date with no duration)"}
                </label>
              </div>

              <ProgrammePredecessorEditor
                task={task}
                tasks={tasks}
                disabled={!canEdit}
                onChange={(predecessors: ProgrammeDependency[]) => patch({ predecessors })}
              />

              <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3">
                <div role="group" aria-label="Position in the list" className="-ml-2 flex items-center">
                  <Button size="sm" variant="ghost" className="w-8 px-0" disabled={!canEdit || index === 0} onClick={() => patch({ sort: index - 1 })} aria-label="Move up" title="Move up">
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button size="sm" variant="ghost" className="w-8 px-0" disabled={!canEdit || index >= tasks.length - 1} onClick={() => patch({ sort: index + 1 })} aria-label="Move down" title="Move down">
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button size="sm" variant="ghost" className="w-8 px-0" disabled={!canEdit || task.outlineLevel <= 1} onClick={() => patch({ outlineLevel: task.outlineLevel - 1 })} aria-label="Move out one level" title="Move out one level">
                    <IndentDecrease className="size-4" aria-hidden="true" />
                  </Button>
                  <Button size="sm" variant="ghost" className="w-8 px-0" disabled={!canEdit || task.outlineLevel >= 5} onClick={() => patch({ outlineLevel: task.outlineLevel + 1 })} aria-label="Move in one level" title="Move in one level">
                    <IndentIncrease className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
                <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => actions.addBelow(task)}>
                  <Plus className="mr-1 size-4" aria-hidden="true" />
                  Add task below
                </Button>
                <Button size="sm" variant="ghost" className="text-error-500 hover:bg-error-50" disabled={!canEdit} onClick={() => actions.remove(task)}>
                  <Trash2 className="mr-1 size-4" aria-hidden="true" />
                  Delete
                </Button>
                <span className="ml-auto flex items-center gap-2">
                  <Button size="sm" variant="secondary" disabled={!actions.editable || task.status === "rejected"} onClick={() => actions.reject(task)}>
                    {plain ? "Remove from plan" : "Reject"}
                  </Button>
                  <Button size="sm" disabled={!actions.editable || task.status === "verified"} onClick={() => actions.verify(task)}>
                    {task.status === "verified" ? (plain ? "Checked" : "Verified") : plain ? "Mark as checked" : "Verify"}
                  </Button>
                </span>
              </div>
            </div>
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}
ProgrammeTaskRow.displayName = "ProgrammeTaskRow";
