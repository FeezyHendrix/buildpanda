import { toIso, toIsoOrNull } from "../../lib/dates.ts";
import { ConflictError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import type { RaiseDelayInput } from "../activities/types.ts";
import { toLogDateString } from "../daily-logs/mappers.ts";
import type { PossibleDelaysRepository } from "./repository.ts";
import type { PossibleDelay, PossibleDelayRow, PossibleDelayStatus, PossibleDelaysDeps, PossibleDelaysJobData } from "./types.ts";

export function toPossibleDelay(row: PossibleDelayRow): PossibleDelay {
  return {
    id: row.id,
    activityId: row.activity_id,
    activityName: row.activity_name ?? row.activity_id,
    entryId: row.entry_id,
    writtenBy: row.author_name ?? null,
    logDate: toLogDateString(row.log_date),
    reasonCode: row.reason_code,
    reasonName: row.reason_name ?? row.reason_code,
    summary: row.summary,
    evidence: row.evidence,
    daysLost: row.days_lost === null ? null : Number(row.days_lost),
    status: row.status,
    delayId: row.delay_id,
    decidedByName: row.decided_by_name,
    decidedAt: toIsoOrNull(row.decided_at),
    createdAt: row.created_at ? toIso(row.created_at) : new Date().toISOString(),
  };
}

export function possibleDelaysService(repo: PossibleDelaysRepository, deps: PossibleDelaysDeps) {
  async function pending(projectId: string, id: string): Promise<PossibleDelayRow> {
    const row = await repo.find(projectId, id);
    if (!row) throw new NotFoundError("Possible delay");
    if (row.status !== "pending") throw new ConflictError("This possible delay was already decided");
    return row;
  }

  return {
    /** Reads one entry for delays and tells the schedule managers when it finds any. */
    async detect(data: PossibleDelaysJobData): Promise<{ found: number }> {
      const entry = await repo.entry(data.projectId, data.entryId);
      if (!entry?.body_text) return { found: 0 };
      const [activities, reasons] = await Promise.all([repo.activities(data.projectId), repo.reasons()]);
      const readings = await deps.read(entry.body_text, entry.log_date, activities, reasons);
      const inserted = await repo.insert(readings.map((r) => ({
        id: generateId("pdly"),
        project_id: data.projectId,
        activity_id: r.activityId,
        entry_id: entry.id,
        log_date: entry.log_date,
        reason_code: r.reasonCode,
        summary: r.summary,
        evidence: r.evidence,
        days_lost: r.daysLost,
        status: "pending",
        delay_id: null,
        decided_by_id: null,
        decided_by_name: null,
        decided_at: null,
      })));
      if (inserted.length > 0) {
        const names = new Map(activities.map((a) => [a.id, a.name]));
        const first = inserted[0]!;
        const more = inserted.length > 1 ? ` and ${inserted.length - 1} more` : "";
        await deps.notifyManagers(data.projectId, {
          title: `Possible delay on ${names.get(first.activity_id) ?? "an activity"}${more}`,
          body: `Panda AI read this in ${entry.author_name ?? "a"} daily log for ${entry.log_date}: "${first.evidence}". Confirm it into the delay register or dismiss it.`,
        }).catch(() => undefined);
      }
      return { found: inserted.length };
    },

    async list(projectId: string, status?: PossibleDelayStatus): Promise<PossibleDelay[]> {
      return (await repo.list(projectId, status)).map(toPossibleDelay);
    },

    /**
     * The manager's confirmation, with the delay as they set it (days lost,
     * who caused it). It is claimed before the delay is raised, so two managers
     * confirming at once cannot record it twice.
     */
    async confirm(projectId: string, id: string, input: RaiseDelayInput, actor: { id: string; name: string }): Promise<PossibleDelay> {
      const row = await pending(projectId, id);
      const claimed = await repo.decide(id, { status: "confirmed", delay_id: null, decided_by_id: actor.id, decided_by_name: actor.name });
      if (!claimed) throw new ConflictError("This possible delay was already decided");
      try {
        const delay = await deps.raiseDelay(projectId, row.activity_id, input, actor);
        await repo.setDelay(id, delay.id);
      } catch (error) {
        await repo.reopen(id);
        throw error;
      }
      return toPossibleDelay((await repo.find(projectId, id))!);
    },

    async dismiss(projectId: string, id: string, actor: { id: string; name: string }): Promise<PossibleDelay> {
      await pending(projectId, id);
      const done = await repo.decide(id, { status: "dismissed", delay_id: null, decided_by_id: actor.id, decided_by_name: actor.name });
      if (!done) throw new ConflictError("This possible delay was already decided");
      return toPossibleDelay((await repo.find(projectId, id))!);
    },
  };
}

export type PossibleDelaysService = ReturnType<typeof possibleDelaysService>;
