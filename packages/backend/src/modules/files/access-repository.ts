import type { Knex } from "knex";
import type { FileReference } from "./access-types.ts";

export function fileAccessRepository(db: Knex) {
  const select = (query: Knex.QueryBuilder, resource: string, action = "view") => query.select("f.id as file_id", "p.project_id", db.raw("? as resource", [resource]), db.raw("? as action", [action]));
  const files = (ids: string[]) => db("uploaded_files as f").whereIn("f.id", ids);
  const htmlReference = (query: Knex.JoinClause, column: string) => query.on(db.raw("strpos(coalesce(??,''), 'data-file-id=\"' || f.id || '\"') > 0 OR strpos(coalesce(??,''), 'data-file-id=' || chr(39) || f.id || chr(39)) > 0", [column, column]));
  const urlReference = (query: Knex.JoinClause, column: string) => query.on(db.raw("strpos(coalesce(??,''), '/files/' || f.id || '/') > 0", [column]));
  return {
    async references(ids: string[], userId: string): Promise<FileReference[]> {
      if (!ids.length) return [];
      const rows = await Promise.all([
        select(files(ids).join("payment_ledger as p", "p.proof_file_id", "f.id"), "finances"),
        select(files(ids).join("project_transactions as p", (q) => q.on("p.receipt_file_id", "f.id").orOn("p.proof_file_id", "f.id")), "finances", "viewCosts").select("p.created_by_id", db.raw("true as expense")),
        select(files(ids).join("purchase_orders as p", (q) => q.on(db.raw("p.attachment_file_ids @> jsonb_build_array(f.id)"))), "finances", "viewCosts"),
        select(files(ids).join("purchase_order_items as i", (q) => q.on(db.raw("i.image_file_ids @> jsonb_build_array(f.id)"))).join("purchase_orders as p", "p.id", "i.purchase_order_id"), "finances", "viewCosts"),
        select(files(ids).join("purchase_order_receipts as r", (q) => q.on(db.raw("r.attachment_file_ids @> jsonb_build_array(f.id)"))).join("purchase_orders as p", "p.id", "r.purchase_order_id"), "finances", "viewCosts"),
        select(files(ids).join("change_requests as p", (q) => q.on(db.raw("p.attachment_file_ids @> jsonb_build_array(f.id) OR p.revisions::jsonb @> jsonb_build_array(jsonb_build_object('attachmentFileIds',jsonb_build_array(f.id)))"))), "change-requests"),
        select(files(ids).join("change_request_comments as c", (q) => q.on(db.raw("c.attachment_file_ids @> jsonb_build_array(f.id)"))).join("change_requests as p", "p.id", "c.change_request_id"), "change-requests"),
        ...["payable", "receivable"].map((direction) => select(files(ids).join("project_invoices as p", "p.source_file_id", "f.id").where("p.direction", direction), "finances", direction === "payable" ? "viewCosts" : "view")),
        select(files(ids).join("project_documents as d", "d.file_id", "f.id").join("project_contracts as p", "p.document_id", "d.id"), "finances"),
        select(files(ids).join("project_documents as p", "p.file_id", "f.id"), "documents"),
        select(files(ids).join("document_versions as v", "v.file_id", "f.id").join("project_documents as p", "p.id", "v.document_id"), "documents"),
        select(files(ids).join("update_media as m", (q) => urlReference(q, "m.url")).join("project_updates as p", "p.id", "m.update_id"), "updates"),
        select(files(ids).join("project_updates as p", (q) => htmlReference(q, "p.description_html")), "updates"),
        select(files(ids).join("daily_log_entries as p", (q) => htmlReference(q, "p.body_html")), "dailyLog"),
        select(files(ids).join("material_ledger_entry_files as m", "m.file_id", "f.id").join("material_ledger_entries as p", "p.id", "m.entry_id"), "materials"),
        select(files(ids).join("rfi_comments as c", (q) => q.on(db.raw("c.attachments @> jsonb_build_array(jsonb_build_object('fileId',f.id))"))).join("rfis as p", "p.id", "c.rfi_id"), "rfis"),
        select(files(ids).join("tasks as p", (q) => htmlReference(q, "p.description_html")), "tasks").select("p.created_by_id", db.raw("true as task"), db.raw("p.assignee_id = ? OR EXISTS (SELECT 1 FROM task_assignees a WHERE a.task_id=p.id AND a.assignee_id=?) as assigned", [userId, userId])),
        select(files(ids).join("messages as m", (q) => q.on(db.raw("m.attachments @> jsonb_build_array(jsonb_build_object('fileId',f.id))"))).join("channels as p", "p.id", "m.channel_id").whereNull("m.deleted_at"), "messages").select("p.organization_id", db.raw("true as conversation"), db.raw("EXISTS(SELECT 1 FROM channel_members cm WHERE cm.channel_id=p.id AND cm.user_id=?) as member", [userId])),
        select(files(ids).join("takeoff_jobs as p", "p.file_id", "f.id"), "takeoffs"),
        select(files(ids).join("proposal_plans as v", "v.file_id", "f.id").join("proposals as p", "p.id", "v.proposal_id"), "proposals").select("p.org_id as organization_id"),
      ]);
      return rows.flat() as FileReference[];
    },
  };
}
