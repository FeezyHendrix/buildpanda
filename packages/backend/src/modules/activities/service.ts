import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { toIso } from "../../lib/dates.ts";
import { DEFAULT_CALENDAR } from "../../lib/working-days.ts";
import { baselineOnFirstMove, plannedDatesMove, recordProgrammeEdit } from "./programme-edits.ts";
import { programmeToMspdiXml } from "./programme-export.ts";
import { buildDelay } from "./delay-mapper.ts";
import { createsDependencyLoop } from "./cascade.ts";
import { constraintForCreate, constraintForUpdate, finishForDuration, touchesSchedule } from "./constraint-input.ts";
import type {
  Activity,
  ActivityDelay,
  ActivityRow,
  CreateActivityInput,
  DelayReasonRow,
  UpdateActivityInput,
  ActivityActor,
  ActivitiesDeps,
} from "./types.ts";
import type { ActivitiesRepository, ActivityUpdatePatch } from "./repository.ts";
export type { ActivitiesDeps } from "./types.ts";

export { deriveStatus } from "./mappers.ts";
import { buildActivity, deriveStatus } from "./mappers.ts";

function assertChronology(start: string, end: string, label: string): void {
  if (new Date(start) > new Date(end)) {
    throw new BadRequestError(`${label} end must be on or after start`);
  }
}

export function activitiesService(
  repository: ActivitiesRepository,
  enqueueRecompute: (projectId: string) => Promise<void> = async () => {},
  soleRealBuildingId: (projectId: string) => Promise<string | undefined> = async () => undefined,
  deps: ActivitiesDeps = {},
) {
  const calendarFor = deps.calendarFor ?? (async () => DEFAULT_CALENDAR);

  function notifyAssignee(
    assigneeId: string | null | undefined,
    projectId: string,
    label: string,
    actorId: string,
    activityId: string,
  ): void {
    if (!deps.notifications || !assigneeId || assigneeId === actorId) return;
    void deps.notifications
      .notify(assigneeId, "activity_assigned", {
        title: "An activity was assigned to you",
        body: label,
        projectId,
        entityId: activityId,
      })
      .catch(() => undefined);
  }

  async function loadPhaseMap(projectId: string): Promise<Map<string, string>> {
    const phases = await repository.phaseNamesForProject(projectId);
    return new Map(phases.map((p) => [p.id, p.name]));
  }

  async function resolveCreateBuildingId(projectId: string, input: CreateActivityInput): Promise<string> {
    let buildingId = input.buildingId ?? null;
    if (input.phaseId) {
      const phase = await repository.phaseById(input.phaseId);
      if (!phase || phase.project_id !== projectId) {
        throw new BadRequestError("phaseId does not belong to this project");
      }
      if (buildingId && buildingId !== phase.building_id) {
        throw new BadRequestError("buildingId must match the selected phase");
      }
      buildingId = phase.building_id;
    }
    if (input.parentActivityId) {
      const parent = await repository.findById(input.parentActivityId);
      if (!parent || parent.project_id !== projectId) {
        throw new BadRequestError("parentActivityId does not belong to this project");
      }
      if (buildingId && buildingId !== parent.building_id) {
        throw new BadRequestError("buildingId must match the parent activity");
      }
      buildingId = parent.building_id;
    }
    if (buildingId) return buildingId;
    const defaultBuildingId = await soleRealBuildingId(projectId);
    if (!defaultBuildingId) throw new BadRequestError("buildingId is required for a multi-building project");
    return defaultBuildingId;
  }

  async function loadReasonMap(codes: string[]): Promise<Map<string, DelayReasonRow>> {
    if (codes.length === 0) return new Map();
    const rows = await repository.reasonsByCodes(codes);
    return new Map(rows.map((r) => [r.code, r]));
  }

  async function loadProjectActivity(
    projectId: string,
    activityId: string,
  ): Promise<ActivityRow> {
    const row = await repository.findById(activityId);
    if (!row || row.project_id !== projectId) {
      throw new NotFoundError("Activity");
    }
    return row;
  }

  async function buildOne(row: ActivityRow): Promise<Activity> {
    const [phases, delayRows, calendar] = await Promise.all([
      loadPhaseMap(row.project_id),
      repository.delaysForActivity(row.id),
      calendarFor(row.project_id),
    ]);
    const reasons = await loadReasonMap(delayRows.map((d) => d.reason_code));
    const delays = delayRows.map((d) => buildDelay(d, reasons.get(d.reason_code)));
    return buildActivity(
      row,
      row.phase_id ? phases.get(row.phase_id) ?? null : null,
      delays,
      calendar,
    );
  }

  return {
    async exportProgrammeXml(
      projectId: string,
      projectName: string,
      buildingId?: string,
    ): Promise<string> {
      return programmeToMspdiXml(projectName, await this.listByProject(projectId, buildingId));
    },

    async listByProject(projectId: string, buildingId?: string): Promise<Activity[]> {
      const rows = await repository.listByProject(projectId, buildingId);
      if (rows.length === 0) return [];
      const [phases, delayRows, calendar] = await Promise.all([
        loadPhaseMap(projectId),
        repository.delaysForActivities(rows.map((r) => r.id)),
        calendarFor(projectId),
      ]);
      const reasons = await loadReasonMap(delayRows.map((d) => d.reason_code));

      const delaysByActivity = new Map<string, ActivityDelay[]>();
      for (const row of delayRows) {
        const list = delaysByActivity.get(row.activity_id) ?? [];
        list.push(buildDelay(row, reasons.get(row.reason_code)));
        delaysByActivity.set(row.activity_id, list);
      }

      return rows.map((row) =>
        buildActivity(
          row,
          row.phase_id ? phases.get(row.phase_id) ?? null : null,
          delaysByActivity.get(row.id) ?? [],
          calendar,
        ),
      );
    },

    async getById(projectId: string, activityId: string): Promise<Activity> {
      const row = await loadProjectActivity(projectId, activityId);
      return buildOne(row);
    },

    async create(
      projectId: string,
      input: CreateActivityInput,
      actor: ActivityActor,
    ): Promise<Activity> {
      assertChronology(input.plannedStartAt, input.plannedEndAt, "Planned");

      const buildingId = await resolveCreateBuildingId(projectId, input);
      // Already checked to be in this project above; read again for its outline level.
      const parent = input.parentActivityId ? await repository.findById(input.parentActivityId) : undefined;

      const row = await repository.create({
        id: generateId("act"),
        project_id: projectId,
        building_id: buildingId,
        phase_id: input.phaseId ?? null,
        name: input.name,
        activity_type: input.activityType,
        // Location is optional on the form; an empty box is "no location", not
        // an empty string the schema then rejects.
        location: input.location?.trim() ? input.location.trim() : null,
        status: input.status ?? "Planned",
        planned_start_at: input.plannedStartAt,
        planned_end_at: input.plannedEndAt,
        worker_count_planned: input.workerCountPlanned ?? 0,
        assignee_id: input.assigneeId ?? null,
        notes: input.notes ?? null,
        wbs_code: input.wbsCode ?? null,
        outline_level: input.outlineLevel ?? (parent ? (parent.outline_level ?? 1) + 1 : null),
        parent_activity_id: parent?.id ?? null,
        predecessors: JSON.stringify(input.predecessors ?? []),
        ...constraintForCreate(input),
        percent_complete: input.percentComplete ?? 0,
        planned_quantity: input.plannedQuantity ?? null,
        quantity_unit: input.quantityUnit?.trim() || null,
        planned_hours: input.plannedHours ?? null,
        duration_days: input.durationDays ?? null,
        baseline_start_at: input.baselineStartAt ?? null,
        baseline_end_at: input.baselineEndAt ?? null,
        is_milestone: input.isMilestone ?? false,
        source: input.source ?? "manual",
        created_by_id: actor.id,
      });
      if ((input.predecessors?.length ?? 0) > 0) {
        await deps.reschedule?.(projectId, { actorId: actor.id, summary: `Placed after its links when ${row.name} was added` });
      }
      await enqueueRecompute(projectId);
      notifyAssignee(row.assignee_id, projectId, row.name, actor.id, row.id);
      return buildOne(await loadProjectActivity(projectId, row.id));
    },

    async update(
      projectId: string,
      activityId: string,
      input: UpdateActivityInput,
      actorId?: string,
    ): Promise<Activity> {
      const existing = await loadProjectActivity(projectId, activityId);
      if (input.durationWorkingDays !== undefined) {
        input = { ...input, plannedEndAt: finishForDuration(input.plannedStartAt ?? toIso(existing.planned_start_at), input.durationWorkingDays, await calendarFor(projectId)) };
      }

      if (input.plannedStartAt && input.plannedEndAt) {
        assertChronology(input.plannedStartAt, input.plannedEndAt, "Planned");
      }
      if (input.actualStartAt && input.actualEndAt) {
        assertChronology(input.actualStartAt, input.actualEndAt, "Actual");
      }
      if (input.phaseId) {
        const phases = await loadPhaseMap(projectId);
        if (!phases.has(input.phaseId)) {
          throw new BadRequestError("phaseId does not belong to this project");
        }
      }

      const patch: ActivityUpdatePatch = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.activityType !== undefined) patch.activity_type = input.activityType;
      if (input.phaseId !== undefined) patch.phase_id = input.phaseId;
      if (input.location !== undefined) {
        patch.location = input.location?.trim() ? input.location.trim() : null;
      }
      if (input.status !== undefined) patch.status = input.status;
      if (input.plannedStartAt !== undefined) patch.planned_start_at = input.plannedStartAt;
      if (input.plannedEndAt !== undefined) patch.planned_end_at = input.plannedEndAt;
      if (input.parentActivityId !== undefined) {
        if (input.parentActivityId === activityId) throw new BadRequestError("An activity cannot be its own parent");
        const parent = input.parentActivityId ? await loadProjectActivity(projectId, input.parentActivityId) : null;
        patch.parent_activity_id = parent?.id ?? null;
        patch.outline_level = parent ? (parent.outline_level ?? 1) + 1 : 1;
      }
      const datesMove = plannedDatesMove(existing, input);
      if (datesMove) Object.assign(patch, baselineOnFirstMove(existing));
      if (input.actualStartAt !== undefined) patch.actual_start_at = input.actualStartAt;
      if (input.actualEndAt !== undefined) patch.actual_end_at = input.actualEndAt;
      if (input.workerCountPlanned !== undefined)
        patch.worker_count_planned = input.workerCountPlanned;
      if (input.notes !== undefined) patch.notes = input.notes;
      if (input.assigneeId !== undefined) patch.assignee_id = input.assigneeId;
      if (input.predecessors !== undefined) {
        if (input.predecessors.length > 0 && createsDependencyLoop(await repository.listByProject(projectId), activityId, input.predecessors)) {
          throw new BadRequestError("These links would make the activity wait on itself. Remove one of the predecessors.");
        }
        patch.predecessors = JSON.stringify(input.predecessors);
      }
      Object.assign(patch, constraintForUpdate(existing, input));
      if (input.percentComplete !== undefined) patch.percent_complete = input.percentComplete;
      if (input.plannedQuantity !== undefined) patch.planned_quantity = input.plannedQuantity;
      if (input.quantityUnit !== undefined) patch.quantity_unit = input.quantityUnit?.trim() || null;
      if (input.plannedHours !== undefined) patch.planned_hours = input.plannedHours;
      if (input.isMilestone !== undefined) patch.is_milestone = input.isMilestone;

      // Actual dates drive status, not the other way round: an activity with an
      // actual finish is complete, whatever the dropdown still says.
      const actualStart =
        input.actualStartAt !== undefined ? input.actualStartAt : existing.actual_start_at;
      const actualEnd = input.actualEndAt !== undefined ? input.actualEndAt : existing.actual_end_at;
      if (input.actualStartAt !== undefined || input.actualEndAt !== undefined) {
        const derived = deriveStatus(input.status ?? existing.status, actualStart, actualEnd);
        if (derived !== existing.status || input.status !== undefined) patch.status = derived;
        if (derived === "Completed" && input.percentComplete === undefined) {
          patch.percent_complete = 100;
        }
      } else if (input.status === "Completed" && input.percentComplete === undefined) {
        patch.percent_complete = 100;
      }

      const updated = await repository.update(activityId, patch);
      if (!updated) throw new ConflictError("Activity update failed");
      const [before, after] = [Number(existing.percent_complete ?? 0), Number(updated.percent_complete ?? 0)];
      if (before !== after && deps.onPercentChange) {
        await deps.onPercentChange({ projectId, activityId, before, after, actorId: actorId ?? null });
      }
      if (datesMove) await recordProgrammeEdit(repository, projectId, existing, updated, actorId ?? null);

      if (input.assigneeId !== undefined && input.assigneeId !== existing.assignee_id) {
        notifyAssignee(updated.assignee_id, projectId, updated.name, actorId ?? "", updated.id);
      }

      if (touchesSchedule(existing, input)) {
        await deps.reschedule?.(projectId, { actorId: actorId ?? null, summary: `Moved by its links after ${updated.name} changed` });
      }

      const affectsSchedule =
        input.plannedStartAt !== undefined ||
        input.plannedEndAt !== undefined ||
        input.phaseId !== undefined ||
        input.status !== undefined ||
        input.percentComplete !== undefined;
      if (affectsSchedule) {
        await enqueueRecompute(projectId);
      }

      return buildOne(await loadProjectActivity(projectId, updated.id));
    },

    async remove(projectId: string, activityId: string): Promise<void> {
      await loadProjectActivity(projectId, activityId);
      await repository.deleteActivity(activityId);
      await deps.reschedule?.(projectId, { actorId: null, summary: "Moved by its links after an activity was removed" });
      await enqueueRecompute(projectId);
    },

    /** The programme's audit trail for one activity — every shift, with days and actor. */
    async listEvents(projectId: string, activityId: string) {
      await loadProjectActivity(projectId, activityId);
      const rows = await repository.eventsForActivity(activityId);
      return rows.map((row) => ({
        id: row.id,
        activityId: row.activity_id,
        kind: row.kind,
        summary: row.summary,
        daysDelta: Number(row.days_delta ?? 0),
        delayId: row.delay_id,
        actorId: row.actor_id,
        createdAt: toIso(row.created_at),
      }));
    },

    listReasons() {
      return repository.listReasons();
    },
  };
}

export type ActivitiesService = ReturnType<typeof activitiesService>;
