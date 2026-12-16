import { settleOutboxItem } from "./sync-write-state";
import { eq } from "drizzle-orm";
import { changeCurrency, changeRequestsApi, changeStatus, type ChangeStatus } from "@/api/change-requests";
import type { Db } from "@/db/client";
import { changeRequestsRepository } from "./change-requests-repository";
import { done, skipped, type OutboxHandlerResult, dropItem, finishItem } from "./outbox-handler";
import { outbox, type OutboxRow } from "./schema";

/** The action that sends a request for approval, by the status the server holds. */
const SEND_FROM: Partial<Record<ChangeStatus, "submit" | "resubmit">> = { Draft: "submit", Rejected: "resubmit" };

export async function pushChangeRequestOutboxItem(
  db: Db,
  item: OutboxRow,
): Promise<OutboxHandlerResult> {
  if (item.resource !== "change-requests") return skipped;

  if (item.operation === "delete") {
    await changeRequestsApi.remove(item.projectId, item.entityId);
    return finishItem(db, item);
  }

  const row = await changeRequestsRepository.findById(db, item.entityId);
  if (!row) return dropItem(db, item);

  const status = changeStatus(row.status);
  const fields = {
    // Older offline rows did not cache the stage. Do not clear a server
    // assignment when replaying an edit that was queued before this upgrade.
    ...(row.stageId ? { stageId: row.stageId } : {}),
    title: row.title,
    description: row.description,
    descriptionHtml: row.descriptionHtml,
    reason: row.reason,
    costImpact: row.costImpact,
    timeImpactDays: row.timeImpactDays,
    currency: changeCurrency(row.currency),
  };

  if (item.operation === "update") {
    const server = await changeRequestsApi.update(item.projectId, row.id, fields);
    // A repeat after a dropped connection finds the request already moved on and skips the action.
    const action = status === "Submitted" ? SEND_FROM[changeStatus(server.status)] : undefined;
    if (action) await changeRequestsApi.act(item.projectId, row.id, action);
    settleOutboxItem(db, item);
    return done(true);
  }

  const server = await changeRequestsApi.create(item.projectId, fields);
  await changeRequestsRepository.reconcileCreate(db, item.projectId, row.id, server);
  await db.delete(outbox).where(eq(outbox.id, item.id));

  // The create route does not take a status: every request starts as a Draft
  // on the server. A request submitted on site before it had signal is moved
  // on by a queued update against the new id — queued, not sent inline, so a
  // drop between the two calls retries the PATCH rather than the POST.
  const latest = await changeRequestsRepository.findById(db, server.id);
  const desiredStatus = latest?.isPendingSync ? changeStatus(latest.status) : status;
  if (latest && desiredStatus !== server.status) {
    await changeRequestsRepository.updateLocal(db, item.projectId, server.id, { status: desiredStatus });
  }
  return done(true);
}
