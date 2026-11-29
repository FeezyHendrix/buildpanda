import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, IndentDecrease, IndentIncrease, Plus, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { Switcher } from "@/components/atoms/switcher";
import { cn } from "@/lib/utils";
import type { PreconProgrammeTask, PreconRowStatus, ProgrammeDependency, UpdateProgrammeTaskInput } from "@/api/precon";
import { ProgrammePredecessorEditor } from "./programme-predecessor-editor";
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
  return Number.isNaN(date.getTime()) ? "—" : dayMonth.format(date);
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

  return (
    <li
      className={cn(
        "border-b border-line-hair last:border-b-0",
        selected && "bg-primary-50/60",
        task.status === "rejected" && "opacity-60",
      )}
    >
      <div
        className={cn("grid grid-cols-[1fr_72px_120px_64px_112px] items-center gap-2 py-1.5 pr-2 text-caption-l", INDENT[task.outlineLevel] ?? "pl-20")}
        onClick={() => onSelect(task.id)}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={open ? "Collapse task" : "Expand task"}
            aria-expanded={open}
            className="h-6 w-6 shrink-0 px-0 text-black-300"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
          >
            {open ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
          </Button>
          {task.isMilestone ? <span aria-hidden="true" className="shrink-0 text-warning-400">◆</span> : null}
          <span className={cn("truncate", isParent ? "font-semibold text-black-500" : "text-ink", task.status === "rejected" && "line-through")}>
            {task.name}
          </span>
          {task.origin !== "ai" ? (
            <span className="shrink-0 rounded-none bg-grey-100 px-1.5 py-0.5 text-caption-s font-medium uppercase tracking-wide text-ink-muted">
              {task.origin === "prompt" ? "Prompted" : "Edited"}
            </span>
          ) : null}
        </div>
        <span className="text-right text-caption-m tabular-nums text-ink-subtle">{task.isMilestone ? "—" : `${task.durationDays} d`}</span>
        <span className="text-right text-caption-m tabular-nums text-ink-muted">
          {formatDay(task.startAt)} → {formatDay(task.finishAt)}
        </span>
        <span className="text-right text-caption-m tabular-nums">
          {task.isCritical ? (
            <span className={plain ? "text-ink-subtle" : "font-semibold text-error-500"} title={plain ? "A delay to this task delays the finish date" : undefined}>{plain ? "none" : "critical"}</span>
          ) : task.totalFloatDays === null ? (
            "—"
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
      </div>

      {open ? (
        <div className={cn("space-y-3 border-t border-line-hair bg-grey-50 py-3 pr-3", INDENT[task.outlineLevel] ?? "pl-20")}>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px_140px]">
            <label className="text-caption-m text-ink-muted">
              Task name
              <input className={inputClass + " mt-1"} defaultValue={task.name} disabled={!canEdit} onBlur={commitText("name")} />
            </label>
            <label className="text-caption-m text-ink-muted">
              Duration (working days)
              <input
                className={inputClass + " mt-1 text-right"}
                inputMode="numeric"
                defaultValue={task.durationDays}
                disabled={!canEdit || task.isMilestone}
                onBlur={commitDuration}
              />
            </label>
            <div className="text-caption-m text-ink-muted">
              Milestone
              <Switcher
                className="mt-1"
                value={task.isMilestone ? "yes" : "no"}
                onChange={(v) => canEdit && v !== (task.isMilestone ? "yes" : "no") && patch({ isMilestone: v === "yes" })}
              />
            </div>
          </div>
          <label className="block text-caption-m text-ink-muted">
            {plain ? "Why this long" : "Basis for the duration"}
            <input className={inputClass + " mt-1"} defaultValue={task.basis ?? ""} disabled={!canEdit} placeholder="e.g. 186 m² of blockwork at 12 m²/day, two gangs" onBlur={commitText("basis")} />
          </label>

          <ProgrammePredecessorEditor
            task={task}
            tasks={tasks}
            disabled={!canEdit}
            onChange={(predecessors: ProgrammeDependency[]) => patch({ predecessors })}
          />

          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            <Button size="sm" variant="ghost" disabled={!canEdit || index === 0} onClick={() => patch({ sort: index - 1 })} aria-label="Move up">
              <ArrowUp className="size-3.5" aria-hidden="true" />
            </Button>
            <Button size="sm" variant="ghost" disabled={!canEdit || index >= tasks.length - 1} onClick={() => patch({ sort: index + 1 })} aria-label="Move down">
              <ArrowDown className="size-3.5" aria-hidden="true" />
            </Button>
            <Button size="sm" variant="ghost" disabled={!canEdit || task.outlineLevel <= 1} onClick={() => patch({ outlineLevel: task.outlineLevel - 1 })} aria-label="Outdent">
              <IndentDecrease className="size-3.5" aria-hidden="true" />
            </Button>
            <Button size="sm" variant="ghost" disabled={!canEdit || task.outlineLevel >= 5} onClick={() => patch({ outlineLevel: task.outlineLevel + 1 })} aria-label="Indent">
              <IndentIncrease className="size-3.5" aria-hidden="true" />
            </Button>
            <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => actions.addBelow(task)}>
              <Plus className="mr-1 size-3.5" aria-hidden="true" />
              Add below
            </Button>
            <Button size="sm" variant="ghost" className="text-error-500 hover:bg-error-50" disabled={!canEdit} onClick={() => actions.remove(task)}>
              <Trash2 className="mr-1 size-3.5" aria-hidden="true" />
              Delete
            </Button>
            <span className="ml-auto flex items-center gap-1.5">
              <Button size="sm" variant="secondary" disabled={!actions.editable || task.status === "rejected"} onClick={() => actions.reject(task)}>
                {plain ? "Remove from plan" : "Reject"}
              </Button>
              <Button size="sm" disabled={!actions.editable || task.status === "verified"} onClick={() => actions.verify(task)}>
                {task.status === "verified" ? (plain ? "Checked" : "Verified") : plain ? "Mark as checked" : "Verify"}
              </Button>
            </span>
          </div>
        </div>
      ) : null}
    </li>
  );
}
ProgrammeTaskRow.displayName = "ProgrammeTaskRow";
