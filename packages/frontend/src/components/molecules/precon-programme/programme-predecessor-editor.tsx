import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/atoms/button";
import type { PreconProgrammeTask, ProgrammeDependency } from "@/api/precon";
import { INPUT_SM_CLASS } from "@/components/atoms/input";
import { cn } from "@/lib/utils";
import { useMeasureProfile } from "@/lib/measure-profile";

// Dependencies are the part of a drafted programme a planner most often has
// to fix, so they get a full editor: pick the task, the link type, the lag.
// Every change is committed at once; the server re-plans and rejects loops.

// `plain` says the same link in words, for people who do not plan in FS and SS.
const DEPENDENCY_TYPES: { value: ProgrammeDependency["type"]; label: string; plain: string }[] = [
  { value: "FS", label: "Finish to start", plain: "starts after it finishes" },
  { value: "SS", label: "Start to start", plain: "starts when it starts" },
  { value: "FF", label: "Finish to finish", plain: "finishes when it finishes" },
  { value: "SF", label: "Start to finish", plain: "finishes when it starts" },
];

/**
 * The one column grid the task form is set on: a wide column, the link-type
 * column, the days column and a slot for a row's remove button. The fields
 * above the links use the same tracks, so every left and right edge lines up.
 */
export const TASK_FORM_GRID = "grid grid-cols-1 gap-x-2 sm:grid-cols-[minmax(0,1fr)_13rem_10.5rem_2.25rem]";

interface Props {
  task: PreconProgrammeTask;
  tasks: PreconProgrammeTask[];
  disabled?: boolean;
  onChange: (predecessors: ProgrammeDependency[]) => void;
}

export function ProgrammePredecessorEditor({ task, tasks, disabled, onChange }: Props) {
  const { plain } = useMeasureProfile();
  const [adding, setAdding] = useState(false);
  const [draftTaskId, setDraftTaskId] = useState("");
  const candidates = tasks.filter((t) => t.id !== task.id && t.status !== "rejected");
  const nameById = new Map(tasks.map((t) => [t.id, t.name]));

  const commit = (next: ProgrammeDependency[]) => onChange(next);

  const setLink = (index: number, patch: Partial<ProgrammeDependency>) =>
    commit(task.predecessors.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const removeLink = (index: number) => commit(task.predecessors.filter((_, i) => i !== index));

  const addLink = () => {
    if (!draftTaskId) return;
    commit([...task.predecessors.filter((p) => p.taskId !== draftTaskId), { taskId: draftTaskId, type: "FS", lagDays: 0 }]);
    setDraftTaskId("");
    setAdding(false);
  };

  return (
    <div className="space-y-1.5">
      <p className="text-caption-m font-medium text-ink-subtle">{plain ? "Waits for" : "Depends on"}</p>
      {task.predecessors.length === 0 && !adding ? (
        <p className="text-caption-m text-ink-muted">{plain ? "Nothing. This task can start on day one." : "No predecessors. This task can start on day one."}</p>
      ) : null}
      <ul className="space-y-1.5">
        {task.predecessors.map((link, index) => (
          <li key={`${link.taskId}-${index}`} className={cn(TASK_FORM_GRID, "items-center gap-y-1.5")}>
            <select
              className={cn(INPUT_SM_CLASS, "min-w-0")}
              value={link.taskId}
              disabled={disabled}
              aria-label="Predecessor task"
              onChange={(e) => setLink(index, { taskId: e.target.value })}
            >
              {!candidates.some((c) => c.id === link.taskId) ? (
                <option value={link.taskId}>{nameById.get(link.taskId) ?? "Unknown task"}</option>
              ) : null}
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              className={cn(INPUT_SM_CLASS, "min-w-0")}
              value={link.type}
              disabled={disabled}
              aria-label="Link type"
              onChange={(e) => setLink(index, { type: e.target.value as ProgrammeDependency["type"] })}
            >
              {DEPENDENCY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {plain ? t.plain : t.label}
                </option>
              ))}
            </select>
            <label className="flex items-center justify-between gap-1.5 text-caption-m text-ink-muted">
              {plain ? "then waits" : "lag"}
              <input
                className={cn(INPUT_SM_CLASS, "w-14 px-2 text-right tabular-nums")}
                inputMode="numeric"
                defaultValue={link.lagDays}
                disabled={disabled}
                aria-label="Lag in working days"
                onBlur={(e) => {
                  const value = Number(e.target.value);
                  if (Number.isFinite(value) && value !== link.lagDays) setLink(index, { lagDays: Math.round(value) });
                }}
              />
              days
            </label>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled}
              aria-label="Remove dependency"
              title="Remove this link"
              className="size-9 px-0 text-ink-muted hover:bg-error-50 hover:text-error-500"
              onClick={() => removeLink(index)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {adding ? (
        <div className={cn(TASK_FORM_GRID, "items-center gap-y-1.5")}>
          <select className={cn(INPUT_SM_CLASS, "min-w-0")} value={draftTaskId} onChange={(e) => setDraftTaskId(e.target.value)} aria-label="Task to depend on">
            <option value="">Choose a task</option>
            {candidates
              .filter((c) => !task.predecessors.some((p) => p.taskId === c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <div className="flex items-center gap-2 sm:col-span-3">
            <Button size="sm" className="h-9" onClick={addLink} disabled={!draftTaskId}>
              Add
            </Button>
            <Button size="sm" variant="ghost" className="h-9" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="ghost" className="-ml-3" disabled={disabled || candidates.length === 0} onClick={() => setAdding(true)}>
          <Plus className="mr-1 size-4" aria-hidden="true" />
          {plain ? "Add a task this waits for" : "Add dependency"}
        </Button>
      )}
    </div>
  );
}
ProgrammePredecessorEditor.displayName = "ProgrammePredecessorEditor";
