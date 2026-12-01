import type { Knex } from "knex";
import {
  COMMITTED_PURCHASE_ORDER_STATUSES,
  type PurchaseOrderItemRow,
  type PurchaseOrderReceiptRow, type NewPurchaseOrderReceipt,
  type PurchaseOrderRow,
  type PurchaseOrderRowWithStage,
  type PurchaseOrderStatus,
  type StageCommittedSumRow,
} from "./types.ts";

export interface NewPurchaseOrderRecord {
  attachment_file_ids?: string;
  id: string;
  project_id: string;
  po_number: string;
  source_file_id?: string | null;
  vendor_name: string;
  supplier_id: string | null;
  material_order_id: string | null;
  status: PurchaseOrderStatus;
  order_date: string | null;
  expected_date: string | null;
  notes: string | null;
  stage_id: string | null;
}

export interface PurchaseOrderUpdatePatch {
  attachment_file_ids?: string;
  po_number?: string;
  source_file_id?: string | null;
  vendor_name?: string;
  supplier_id?: string | null;
  status?: PurchaseOrderStatus;
  order_date?: string | null;
  expected_date?: string | null;
  issued_at?: string | null;
  issued_by_id?: string | null;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  closed_at?: string | null;
  over_receipt?: boolean;
  notes?: string | null;
  stage_id?: string | null;
}

export interface NewPurchaseOrderItemRecord {
  unit?: string | null; image_file_ids?: string;
  id: string;
  purchase_order_id: string;
  description: string;
  quantity: string;
  unit_price: string;
}

function databasePatch(patch: PurchaseOrderUpdatePatch, db: Knex) {
  const { attachment_file_ids, ...body } = patch;
  return { ...body, ...(attachment_file_ids === undefined ? {} : { attachment_file_ids: db.raw("?::jsonb", [attachment_file_ids]) }) };
}

function withStage(db: Knex) {
  return db<PurchaseOrderRow>("purchase_orders")
    .select("purchase_orders.*", "project_phases.name as stage_name")
    .leftJoin("project_phases", "project_phases.id", "purchase_orders.stage_id");
}

export function purchaseOrdersRepository(db: Knex) {
  return {
    async hasReceiptFile(purchaseOrderId: string, fileId: string) {
      return Boolean(await db("purchase_order_receipt_files").where({ purchase_order_id: purchaseOrderId }).whereIn("file_id",
        db("uploaded_files").select("id").where("id", fileId).orWhereIn("content_sha256",
          db("uploaded_files").select("content_sha256").where({ id: fileId }).whereNotNull("content_sha256"))).first());
    },
    async attachReceiptFile(purchaseOrderId: string, fileId: string, actorId: string) {
      await db("purchase_order_receipt_files").insert({ purchase_order_id: purchaseOrderId, file_id: fileId, created_by_id: actorId });
    },
    listReceipts(ids: string[]): Promise<PurchaseOrderReceiptRow[]> { return db("purchase_order_receipts").whereIn("purchase_order_id", ids).orderBy("created_at"); },
    listByProject(projectId: string): Promise<PurchaseOrderRowWithStage[]> {
      return withStage(db)
        .where("purchase_orders.project_id", projectId)
        .orderBy("purchase_orders.created_at", "desc") as unknown as Promise<PurchaseOrderRowWithStage[]>;
    },

    findById(id: string): Promise<PurchaseOrderRowWithStage | undefined> {
      return withStage(db)
        .where("purchase_orders.id", id)
        .first() as unknown as Promise<PurchaseOrderRowWithStage | undefined>;
    },

    findByNumber(projectId: string, poNumber: string): Promise<PurchaseOrderRow | undefined> {
      return db<PurchaseOrderRow>("purchase_orders")
        .where({ project_id: projectId, po_number: poNumber })
        .first();
    },

    /** Every PO number already used on the project, for allocating the next. */
    async listNumbers(projectId: string): Promise<string[]> {
      const rows = await db("purchase_orders").where({ project_id: projectId }).select("po_number");
      return (rows as Array<{ po_number: string }>).map((r) => r.po_number);
    },

    // Money committed to suppliers per stage: only POs that have actually been
    // issued count, and a cancelled or draft order commits nothing.
    committedByStage(projectId: string): Promise<StageCommittedSumRow[]> {
      return db("purchase_orders as po")
        .join("purchase_order_items as it", "it.purchase_order_id", "po.id")
        .where("po.project_id", projectId)
        .whereNotNull("po.stage_id")
        .whereIn("po.status", [...COMMITTED_PURCHASE_ORDER_STATUSES])
        .groupBy("po.stage_id")
        .select("po.stage_id")
        .sum({ total: db.raw("it.quantity * it.unit_price") }) as unknown as Promise<StageCommittedSumRow[]>;
    },

    listItemsForPurchaseOrders(purchaseOrderIds: string[]): Promise<PurchaseOrderItemRow[]> {
      if (purchaseOrderIds.length === 0) return Promise.resolve([]);
      return db<PurchaseOrderItemRow>("purchase_order_items")
        .whereIn("purchase_order_id", purchaseOrderIds)
        .orderBy("created_at", "asc");
    },

    async create(
      record: NewPurchaseOrderRecord,
      items: NewPurchaseOrderItemRecord[],
    ): Promise<PurchaseOrderRow> {
      return db.transaction(async (trx) => {
        const [row] = await trx<PurchaseOrderRow>("purchase_orders")
          .insert({ ...record, attachment_file_ids: trx.raw("?::jsonb", [record.attachment_file_ids ?? "[]"]) })
          .returning("*");
        if (!row) throw new Error("Failed to insert purchase order");
        if (items.length > 0) await trx("purchase_order_items").insert(items);
        return row;
      });
    },

    async update(
      id: string,
      patch: PurchaseOrderUpdatePatch,
      items: NewPurchaseOrderItemRecord[],
    ): Promise<PurchaseOrderRow | undefined> {
      return db.transaction(async (trx) => {
        const [row] = await trx<PurchaseOrderRow>("purchase_orders")
          .where({ id })
          .update(databasePatch(patch, db))
          .returning("*");
        if (!row) return undefined;
        await trx("purchase_order_items").where({ purchase_order_id: id }).delete();
        if (items.length > 0) await trx("purchase_order_items").insert(items);
        return row;
      });
    },

    /** Status-only move: the lines are untouched, which is the point of an action. */
    async transition(id: string, patch: PurchaseOrderUpdatePatch): Promise<PurchaseOrderRow | undefined> {
      const [row] = await db<PurchaseOrderRow>("purchase_orders")
        .where({ id })
        .update(databasePatch(patch, db))
        .returning("*");
      return row;
    },

    /** Receipt quantities and the resulting status, applied together. */
    async applyReceipt(
      id: string,
      received: Array<{ itemId: string; receivedQuantity: number }>,
      patch: PurchaseOrderUpdatePatch,
      receipt?: NewPurchaseOrderReceipt,
    ): Promise<PurchaseOrderRow | undefined> {
      return db.transaction(async (trx) => {
        await trx("purchase_orders").where({ id }).forUpdate().first("id");
        if (receipt) await trx("purchase_order_receipts").insert({ ...receipt, lines: JSON.stringify(receipt.lines), attachment_file_ids: JSON.stringify(receipt.attachment_file_ids) });
        for (const line of received) {
          await trx("purchase_order_items")
            .where({ id: line.itemId, purchase_order_id: id })
            .update({ received_quantity: String(line.receivedQuantity) });
        }
        const [row] = await trx<PurchaseOrderRow>("purchase_orders")
          .where({ id })
          .update(databasePatch(patch, db))
          .returning("*");
        return row;
      });
    },

    async deletePurchaseOrder(id: string): Promise<number> {
      return db("purchase_orders").where({ id }).delete();
    },
  };
}

export type PurchaseOrdersRepository = ReturnType<typeof purchaseOrdersRepository>;
