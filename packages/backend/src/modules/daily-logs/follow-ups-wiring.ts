import type { Knex } from "knex";
import type { QueueManager } from "../../lib/queue/index.ts";
import type { AuthorizationRequest, AuthorizedProject } from "../../lib/authorization-request.ts";
import { chatJsonValidated } from "../../lib/llm.ts";
import { contractsRepository } from "../contracts/repository.ts";
import { inspectionsRepository } from "../inspections/repository.ts";
import { inspectionsService } from "../inspections/service.ts";
import { invoicesRepository } from "../invoices/repository.ts";
import { invoicesService } from "../invoices/service.ts";
import { buildLookAheadsService } from "../look-aheads/wiring.ts";
import { buildMaterialsServices } from "../materials-equipment/wiring.ts";
import { buildMaterialsLedgerService } from "../materials-ledger/wiring.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import { buildRfiServices } from "../rfis/wiring.ts";
import { risksRepository } from "../risks/repository.ts";
import { risksService } from "../risks/service.ts";
import { buildTransactionsService } from "../transactions/wiring.ts";
import { followUpsService } from "./follow-ups.ts";
import { dailyLogsRepository } from "./repository.ts";
import { buildDailyLogsService } from "./wiring.ts";
import type { FollowUpKind } from "./types.ts";

const DAY_MS = 86_400_000;

/** A record counts as "around the day" when any of its dates falls within a day either side of the log date. */
function around(logDate: string, ...dates: Array<string | null | undefined>): boolean {
  const day = Date.parse(`${logDate}T00:00:00Z`);
  return dates.some((d) => d && Math.abs(Date.parse(d.slice(0, 10) + "T00:00:00Z") - day) <= DAY_MS);
}

const shift = (logDate: string, days: number) => new Date(Date.parse(`${logDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const line = (...parts: Array<string | number | null | undefined>) => parts.filter((p) => p !== null && p !== undefined && p !== "").join(", ");

export function buildFollowUpsService(db: Knex) {
  return followUpsService({
    entryById: (entryId) => dailyLogsRepository(db).findEntryById(entryId),
    ask: (messages, schema) => chatJsonValidated(messages, schema, { promptId: "daily-log.follow-ups" }),
  });
}

/**
 * What each module already holds around the log date, read through that
 * module's own service. The caller picks out the kinds this person may record.
 */
export function buildFollowUpSources(
  db: Knex,
  queue: QueueManager | undefined,
  request: AuthorizationRequest,
  project: AuthorizedProject,
  logDate: string,
): Record<FollowUpKind, () => Promise<string[]>> {
  const orgId = project.organization_id ?? project.owner_id ?? project.id;
  const notifications = () => notificationsService(notificationsRepository(db), queue);
  return {
    // a head count already on the day's record closes this kind: the model is told, and has nothing to add
    crew: async () => {
      const day = await buildDailyLogsService(db, queue).getDay(project.id, logDate).catch(() => null);
      return day && day.workersPresent > 0 ? [`${day.workersPresent} people on site, already recorded. Do not report a head count.`] : [];
    },
    materialRequest: async () =>
      (await buildMaterialsServices({ db }).service.listMaterialOrders(project.id))
        .filter((o) => !["Cancelled", "Rejected", "Delivered"].includes(o.status))
        .map((o) => line(`${o.quantity} ${o.unit} ${o.materialName}`, o.title)),
    lookAhead: async () =>
      (await buildLookAheadsService(db).list(project.id, {}))
        .filter((l) => l.endDate >= logDate)
        .map((l) => line(l.name, l.description)),
    // shortcut: tasks are not checked for a match, because who may see a task is decided per task. Upgrade if repeats become a nuisance.
    task: async () => [],
    // shortcut: reads the 200 newest receipts; a back-filled log older than that could repeat a suggestion
    delivery: async () =>
      (await buildMaterialsLedgerService(db, queue).listLedger(project.id, { entryType: "IN", limit: 200 }))
        .filter((e) => e.status !== "Voided" && around(logDate, e.occurredAt, e.createdAt))
        .map((e) => line(`${e.quantity} ${e.unit} ${e.materialName}`, e.supplier, e.deliveryNote)),
    expense: async () =>
      (await buildTransactionsService(db, request, project).list(project.id, orgId, { from: shift(logDate, -1), to: shift(logDate, 1) }))
        .map((t) => line(t.title, t.vendor, t.amount)),
    invoice: async () => {
      const contracts = contractsRepository(db);
      const service = invoicesService(invoicesRepository(db), { mainContractId: async (id) => (await contracts.findMain(id))?.id ?? null });
      return (await service.listByProject(project.id))
        .filter((i) => !i.voidedAt && around(logDate, i.issueDate))
        .map((i) => line(i.vendorName, i.number, i.totalInvoiced));
    },
    inspection: async () =>
      (await inspectionsService(inspectionsRepository(db), { notifications: notifications() } as never).listByProject(project.id))
        .filter((i) => around(logDate, i.scheduledAt, i.inspectedAt))
        .map((i) => line(i.title, i.category, i.location)),
    rfi: async () =>
      (await buildRfiServices(db, queue).service.list(project.id, {}))
        .filter((r) => around(logDate, r.createdAt))
        .map((r) => r.subject),
    // every open risk counts: a hazard raised last month is still on the register
    risk: async () =>
      (await risksService(risksRepository(db), { db, notifications: notifications() } as never).listByProject(project.id)).map((r) => r.title),
  };
}
