import type { FilesService } from "../files/service.ts";
import type { PurchaseOrder, PurchaseOrderReceiptRow } from "./types.ts";
export async function purchaseOrderAttachments(projectId: string, orders: PurchaseOrder[], receipts: PurchaseOrderReceiptRow[], files?: Pick<FilesService, "findRows">) {
  const ids = new Set(orders.flatMap((order) => [...order.attachmentFileIds ?? [], ...order.items.flatMap((item) => item.imageFileIds ?? [])]));
  for (const receipt of receipts) for (const id of receipt.attachment_file_ids) ids.add(id);
  const rows = files ? await files.findRows([...ids]) : [];
  const byId = new Map(rows.filter((file) => file.project_id === projectId).map((file) => [file.id, file]));
  const resolve = (ids: string[]) => ids.flatMap((fileId) => { const file = byId.get(fileId); return file ? [{ fileId, fileName: file.file_name }] : []; });
  return orders.map((order) => ({ ...order, attachments: resolve(order.attachmentFileIds ?? []), items: order.items.map((item) => ({ ...item, images: resolve(item.imageFileIds ?? []) })),
    receipts: receipts.filter((receipt) => receipt.purchase_order_id === order.id).map((receipt) => ({ id: receipt.id, lines: receipt.lines, note: receipt.note, receivedAt: receipt.received_at,
      createdById: receipt.created_by_id, createdAt: new Date(receipt.created_at).toISOString(), attachmentFileIds: receipt.attachment_file_ids, attachments: resolve(receipt.attachment_file_ids) })),
  }));
}
