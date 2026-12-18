import { toIso, toIsoOrNull } from "../../lib/dates.ts";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import { toLogDateString } from "../daily-logs/mappers.ts";
import type { DailyLogRecordsRepository } from "./repository.ts";
import {
  MAX_ESCALATIONS,
  MAX_VISITORS,
  type DailyLogEscalation,
  type DailyLogRecordsDeps,
  type DailyLogVisitor,
  type EntryRecords,
  type EntryRecordsInput,
  type EscalationRow,
  type EscalationStatus,
  type PreparedRecords,
  type RecordsPerson,
  type VisitorRow,
} from "./types.ts";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value: string | null | undefined, max: number): string | null => {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed.slice(0, max) : null;
};
const time = (value: string | null | undefined, field: string): string | null => {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  if (!TIME.test(trimmed)) throw new BadRequestError(`${field} must be a time such as 09:30`);
  return trimmed;
};

function toVisitor(row: VisitorRow): DailyLogVisitor {
  return { id: row.id, name: row.name, company: row.company, purpose: row.purpose, timeIn: row.time_in, timeOut: row.time_out };
}

export function toEscalation(row: EscalationRow): DailyLogEscalation {
  return {
    id: row.id,
    entryId: row.entry_id,
    logDate: toLogDateString(row.log_date),
    title: row.title,
    details: row.details,
    priority: row.priority,
    escalatedToId: row.escalated_to_id,
    escalatedToName: row.escalated_to_name ?? null,
    raisedById: row.raised_by_id,
    raisedByName: row.raised_by_name,
    status: row.status,
    resolution: row.resolution,
    resolvedByName: row.resolved_by_name,
    resolvedAt: toIsoOrNull(row.resolved_at),
    createdAt: row.created_at ? toIso(row.created_at) : new Date().toISOString(),
  };
}

export function dailyLogRecordsService(repository: DailyLogRecordsRepository, deps: DailyLogRecordsDeps) {
  /** People an escalation can go to: anyone who can read the daily log. */
  const recipients = (projectId: string) => deps.peopleWith(projectId, "dailyLog", "view");
  /** Who gets an escalation nobody was picked for: the people who manage the log. */
  const managers = (projectId: string) => deps.peopleWith(projectId, "dailyLog", "void");

  return {
    recipients,

    /** Checks the lists before the entry is written, so a bad row never leaves a half-saved entry. */
    async prepare(projectId: string, input: EntryRecordsInput): Promise<PreparedRecords> {
      const visitors = (input.visitors ?? []).filter((v) => v.name?.trim());
      const escalations = (input.escalations ?? []).filter((e) => e.title?.trim());
      if (visitors.length > MAX_VISITORS) throw new BadRequestError(`An entry can list up to ${MAX_VISITORS} visitors`);
      if (escalations.length > MAX_ESCALATIONS) throw new BadRequestError(`An entry can raise up to ${MAX_ESCALATIONS} escalations`);
      const picked = [...new Set(escalations.map((e) => e.escalatedToId).filter((id): id is string => Boolean(id)))];
      const allowed = new Map(picked.length > 0 ? (await recipients(projectId)).map((p) => [p.id, p.name]) : []);
      if (picked.some((id) => !allowed.has(id))) throw new BadRequestError("An escalation can only go to someone who can read this project's daily log");
      return {
        visitors: visitors.map((v) => ({
          name: v.name.trim().slice(0, 200),
          company: text(v.company, 200),
          purpose: text(v.purpose, 500),
          timeIn: time(v.timeIn, "Time in"),
          timeOut: time(v.timeOut, "Time out"),
        })),
        escalations: escalations.map((e) => ({
          title: e.title.trim().slice(0, 300),
          details: text(e.details, 4000),
          priority: e.priority === "urgent" ? "urgent" : "normal",
          escalatedToId: e.escalatedToId ?? null,
          escalatedToName: e.escalatedToId ? allowed.get(e.escalatedToId) ?? null : null,
        })),
      };
    },

    /** Stores the lists against the saved entry and tells each escalation's recipients. */
    async saveForEntry(
      entry: { id: string; projectId: string; logDate: string },
      author: { id: string; name: string },
      prepared: PreparedRecords,
    ): Promise<EntryRecords> {
      const visitorRows: VisitorRow[] = prepared.visitors.map((v) => ({
        id: generateId("dlvis"), project_id: entry.projectId, entry_id: entry.id,
        name: v.name, company: v.company, purpose: v.purpose, time_in: v.timeIn, time_out: v.timeOut,
      }));
      const escalationRows: EscalationRow[] = prepared.escalations.map((e) => ({
        id: generateId("dlesc"), project_id: entry.projectId, entry_id: entry.id, log_date: entry.logDate,
        title: e.title, details: e.details, priority: e.priority, escalated_to_id: e.escalatedToId, escalated_to_name: e.escalatedToName,
        raised_by_id: author.id, raised_by_name: author.name, status: "open",
        resolution: null, resolved_by_id: null, resolved_by_name: null, resolved_at: null,
      }));
      await repository.insert(visitorRows, escalationRows.map(({ escalated_to_name: _name, ...row }) => row));

      if (escalationRows.length > 0) {
        const projectName = await repository.projectName(entry.projectId);
        const fallback = escalationRows.some((e) => !e.escalated_to_id) ? await managers(entry.projectId) : [];
        for (const row of escalationRows) {
          const to = row.escalated_to_id ? [row.escalated_to_id] : fallback.map((p) => p.id);
          const urgent = row.priority === "urgent" ? "Urgent: " : "";
          for (const userId of to.filter((id) => id !== author.id)) {
            await deps.notifyEscalation(userId, {
              title: `${urgent}${author.name} escalated "${row.title}" on ${projectName}`,
              body: row.details ?? `Raised in the daily log for ${entry.logDate}. Mark it resolved once it is dealt with.`,
              projectId: entry.projectId,
            }).catch(() => undefined);
          }
        }
      }
      return { visitors: visitorRows.map(toVisitor), escalations: escalationRows.map(toEscalation) };
    },

    async forEntries(entryIds: string[]): Promise<Map<string, EntryRecords>> {
      const [visitors, escalations] = await Promise.all([repository.visitorsForEntries(entryIds), repository.escalationsForEntries(entryIds)]);
      const out = new Map<string, EntryRecords>();
      const slot = (id: string) => {
        const current = out.get(id) ?? { visitors: [], escalations: [] };
        out.set(id, current);
        return current;
      };
      for (const row of visitors) slot(row.entry_id).visitors.push(toVisitor(row));
      for (const row of escalations) slot(row.entry_id).escalations.push(toEscalation(row));
      return out;
    },

    async list(projectId: string, status?: EscalationStatus): Promise<DailyLogEscalation[]> {
      return (await repository.listEscalations(projectId, status)).map(toEscalation);
    },

    /** The person it went to, the person who raised it, or a manager of the log closes it, with a note. */
    async resolve(
      projectId: string,
      id: string,
      resolution: string,
      actor: { id: string; name: string; canManage: boolean },
      projectName: string,
    ): Promise<DailyLogEscalation> {
      const note = resolution.trim();
      if (!note) throw new BadRequestError("Say how the escalation was resolved");
      const row = await repository.findEscalation(projectId, id);
      if (!row) throw new NotFoundError("Escalation");
      if (row.status === "resolved") throw new ConflictError("This escalation is already resolved");
      const involved = row.escalated_to_id === actor.id || row.raised_by_id === actor.id;
      if (!involved && !actor.canManage) throw new ForbiddenError("Only the person it went to, the person who raised it or a daily log manager can resolve this");
      if (!(await repository.resolve(id, { resolution: note.slice(0, 4000), resolved_by_id: actor.id, resolved_by_name: actor.name }))) {
        throw new ConflictError("This escalation is already resolved");
      }
      if (row.raised_by_id && row.raised_by_id !== actor.id) {
        await deps.notifyResolved(row.raised_by_id, {
          title: `${actor.name} resolved "${row.title}" on ${projectName}`,
          body: note.slice(0, 500),
          projectId,
        }).catch(() => undefined);
      }
      const updated = await repository.findEscalation(projectId, id);
      if (!updated) throw new NotFoundError("Escalation");
      return toEscalation(updated);
    },
  };
}

export type DailyLogRecordsService = ReturnType<typeof dailyLogRecordsService>;
export type { RecordsPerson };
