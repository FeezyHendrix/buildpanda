import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { parsePredecessors } from "@buildpanda/gantt";
import { rowNumbers, type GanttCellKey, type GanttLinkRequest, type GanttRow } from "@buildpanda/gantt/react";
import { activitiesApi, type UpdateActivityInput } from "@/api/activities";
import { activityKeys, projectKeys, stageKeys } from "@/hooks/query-keys";
import { errorMessage } from "@/lib/api-error";
import type { Activity, ActivityDependency } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { isActivityRow } from "./schedule/schedule-gantt-data";

type Body = Omit<UpdateActivityInput, "projectId" | "activityId">;
interface Edit {
  activityId: string;
  forward: Body;
  back: Body;
}

const HISTORY_LIMIT = 50;
const midnight = (date: string) => `${date}T00:00:00.000Z`;

/** What it takes to put an activity's dates and pin back exactly as they were. */
function datesOf(a: Activity): Body {
  return { plannedStartAt: a.plannedStartAt, plannedEndAt: a.plannedEndAt, constraintType: a.constraintType ?? "ASAP", constraintDate: a.constraintDate ?? null };
}

function withLink(preds: ActivityDependency[], link: GanttLinkRequest): ActivityDependency[] {
  return [...preds.filter((p) => p.activityId !== link.predecessorId), { activityId: link.predecessorId, type: link.type, lagDays: 0 }];
}

/**
 * Turns what a person does on the chart into saved changes. Each change is one
 * PATCH; the server reschedules the programme and the chart redraws from it.
 * A dragged bar stays where it was dropped until the saved dates arrive, and
 * every change can be undone with the exact opposite change.
 */
export function useProgrammeEditor(projectId: string, activities: Activity[], rows: GanttRow[], canEdit: boolean) {
  const qc = useQueryClient();
  const past = useRef<Edit[]>([]);
  const future = useRef<Edit[]>([]);
  const [, setVersion] = useState(0);
  const [unpinning, setUnpinning] = useState(false);
  const [overrides, setOverrides] = useState<Map<string, { start: string; finish: string }>>(() => new Map());
  const byId = new Map(activities.map((a) => [a.id, a]));

  // Saved dates have arrived: drop the stand-ins.
  useEffect(() => setOverrides((prev) => (prev.size === 0 ? prev : new Map())), [activities]);

  const send = useCallback(
    async (activityId: string, body: Body) => {
      if (!canEdit) throw new Error("You do not have permission to change the programme.");
      try {
        await activitiesApi.update(projectId, activityId, body);
      } catch (error) {
        setOverrides((prev) => (prev.size === 0 ? prev : new Map()));
        toast(errorMessage(error, "Could not save that change to the programme."));
        throw error;
      } finally {
        await Promise.all([
          qc.invalidateQueries({ queryKey: activityKeys.all(projectId) }),
          qc.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
          qc.invalidateQueries({ queryKey: stageKeys.all(projectId) }),
        ]);
      }
    },
    [canEdit, projectId, qc],
  );

  function apply(activityId: string, forward: Body, back: Body): Promise<void> {
    return send(activityId, forward).then(() => {
      past.current.push({ activityId, forward, back });
      if (past.current.length > HISTORY_LIMIT) past.current.shift();
      future.current = [];
      setVersion((v) => v + 1);
    }, () => undefined);
  }

  /** Takes the pin off, so the links place the activity again; undo puts the pin back. */
  function unpin(id: string) {
    const activity = byId.get(id);
    if (!activity || (activity.constraintType ?? "ASAP") === "ASAP") return;
    setUnpinning(true);
    void apply(id, { constraintType: "ASAP" }, datesOf(activity)).finally(() => setUnpinning(false));
  }

  function move(id: string, start: string) {
    const activity = byId.get(id);
    const row = rows.find((r) => r.id === id);
    if (!activity || !row || !isActivityRow(id)) return;
    const shift = Date.parse(start) - Date.parse(row.start);
    setOverrides((prev) => new Map(prev).set(id, { start, finish: new Date(Date.parse(row.finish) + shift).toISOString().slice(0, 10) }));
    apply(id, { plannedStartAt: midnight(start), durationWorkingDays: row.duration }, datesOf(activity));
  }

  function resize(id: string, finish: string) {
    const activity = byId.get(id);
    const row = rows.find((r) => r.id === id);
    if (!activity || !row || !isActivityRow(id)) return;
    setOverrides((prev) => new Map(prev).set(id, { start: row.start, finish }));
    apply(id, { plannedEndAt: midnight(finish) }, datesOf(activity));
  }

  function link(request: GanttLinkRequest) {
    const successor = byId.get(request.successorId);
    if (!successor || !isActivityRow(request.predecessorId)) return;
    apply(successor.id, { predecessors: withLink(successor.predecessors, request) }, { predecessors: successor.predecessors, ...datesOf(successor) });
  }

  function unlink(request: { predecessorId: string; successorId: string }) {
    const successor = byId.get(request.successorId);
    if (!successor) return;
    apply(successor.id, { predecessors: successor.predecessors.filter((p) => p.activityId !== request.predecessorId) }, { predecessors: successor.predecessors, ...datesOf(successor) });
  }

  function editCell(id: string, key: GanttCellKey, value: string) {
    const activity = byId.get(id);
    if (!activity) return;
    const text = value.trim();
    if (key === "name") {
      if (text) apply(id, { name: text }, { name: activity.name });
      return;
    }
    if (key === "start" && /^\d{4}-\d{2}-\d{2}$/.test(text)) return move(id, text);
    if (key === "finish" && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
      if (text < activity.plannedStartAt.slice(0, 10)) return void toast("The finish cannot be before the start.");
      return resize(id, text);
    }
    if (key === "duration") {
      const days = Number(text);
      if (!Number.isInteger(days) || days < 0) return void toast("Type the duration as a whole number of working days.");
      return apply(id, { durationWorkingDays: days, isMilestone: days === 0 }, { ...datesOf(activity), isMilestone: activity.isMilestone });
    }
    if (key === "predecessors") {
      const numbers = rowNumbers(rows);
      const idByNumber = new Map([...numbers].map(([rowId, n]) => [n, rowId]));
      const parsed = parsePredecessors(text, (n) => {
        const rowId = idByNumber.get(n);
        return rowId && isActivityRow(rowId) && rowId !== id ? rowId : undefined;
      });
      if (parsed.invalid.length > 0) {
        return void toast(`Could not read ${parsed.invalid.join(", ")}. Use row numbers of activities, such as 3 or 3FS+2d.`);
      }
      const predecessors = parsed.links.map((l) => ({ activityId: l.predecessorId, type: l.type, lagDays: l.lag }));
      apply(id, { predecessors }, { predecessors: activity.predecessors, ...datesOf(activity) });
    }
  }

  const step = (from: React.MutableRefObject<Edit[]>, to: React.MutableRefObject<Edit[]>, pick: (e: Edit) => Body) => {
    const edit = from.current.pop();
    if (!edit) return;
    to.current.push(edit);
    setVersion((v) => v + 1);
    void send(edit.activityId, pick(edit)).catch(() => undefined);
  };

  return {
    rows: overrides.size === 0 ? rows : rows.map((r) => (overrides.has(r.id) ? { ...r, ...overrides.get(r.id)! } : r)),
    move, resize, link, unlink, editCell, unpin, unpinning,
    undo: () => step(past, future, (e) => e.back),
    redo: () => step(future, past, (e) => e.forward),
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
