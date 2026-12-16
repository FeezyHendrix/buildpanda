import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFinanceTestApp, needsDatabase } from "./design-test-app.ts";

test("PO units, line photos, attachments and partial receipt evidence survive reads; receipt quantities are cumulative", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const image = await f.file(), delivery = await f.file({ file_name: "delivery.pdf", mime_type: "application/pdf" });
    const po = await f.call("POST", "purchase-orders", { vendorName: "Cement supplier", attachmentFileIds: [delivery.id], items: [{ description: "Cement", quantity: 10, unitPrice: 100.01, unit: "bags", imageFileIds: [image.id] }] }, 201);
    assert.equal(po.items[0].unit, "bags"); assert.equal(po.items[0].images[0].fileName, "proof.png"); assert.equal(po.attachments[0].fileName, "delivery.pdf");
    await f.call("POST", `purchase-orders/${po.id}/issue`, {});
    f.state.grants.finances = ["viewCosts", "manage"];
    await f.call("POST", `purchase-orders/${po.id}/receive`, { lines: [{ itemId: po.items[0].id, receivedQuantity: 3 }] }, 403);
    f.state.grants.finances.push("approve");
    const first = await f.call("POST", `purchase-orders/${po.id}/receive`, { lines: [{ itemId: po.items[0].id, receivedQuantity: 3 }], receivedAt: "2026-01-10", attachmentFileIds: [delivery.id], note: "Three bags arrived" });
    assert.equal(first.status, "PartiallyReceived"); assert.equal(first.items[0].receivedQuantity, 3); assert.equal(first.receipts.length, 1);
    assert.equal(first.receipts[0].createdById, f.userId); assert.equal(first.receipts[0].receivedAt, "2026-01-10");
    const second = await f.call("POST", `purchase-orders/${po.id}/receive`, { lines: [{ itemId: po.items[0].id, receivedQuantity: 5 }], receivedAt: "2026-01-11" });
    assert.equal(second.items[0].receivedQuantity, 5); assert.equal(second.receipts.length, 2); assert.equal(second.receipts[0].attachments[0]?.fileId ?? second.receipts[1].attachments[0]?.fileId, delivery.id);
    await f.call("PUT", `purchase-orders/${po.id}`, { vendorName: "Changed", items: [{ description: "Cement", quantity: 9, unitPrice: 100 }] }, 409);
    await f.call("POST", `purchase-orders/${po.id}/receive`, { lines: [{ itemId: po.items[0].id, receivedQuantity: 4 }] });
    const page = await f.call("GET", "purchase-orders?page=1&q=cement"); assert.equal(page.total, 1); assert.equal(page.items[0].items[0].unit, "bags");
    const csv = await f.call("GET", "purchase-orders/export.csv?q=nomatch"); assert.ok(!csv.includes("Cement supplier"));
    f.state.grants = {}; await f.call("GET", "purchase-orders", undefined, 403); await f.call("GET", `/files/${delivery.id}/download`, undefined, 403);
  } finally { await f.close(); }
});

test("change orders retain attachment revisions, threaded comments and decisions; cross-record replies and forbidden comments fail", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const proof = await f.file();
    const change = await f.call("POST", "change-requests", { title: "Wider foundation", costImpact: 150, timeImpactDays: 2, attachmentFileIds: [proof.id] }, 201);
    assert.equal(change.attachments[0].fileName, "proof.png");
    const comment = await f.call("POST", `change-requests/${change.id}/comments`, { body: "Plan attached", attachmentFileIds: [proof.id] }, 201);
    const reply = await f.call("POST", `change-requests/${change.id}/comments`, { body: "Received", parentId: comment.id }, 201); assert.equal(reply.parentId, comment.id);
    const otherChange = await f.call("POST", "change-requests", { title: "Another change" }, 201);
    await f.call("POST", `change-requests/${otherChange.id}/comments`, { body: "Wrong thread", parentId: comment.id }, 400);
    await f.call("POST", `change-requests/${change.id}/submit`, {});
    await f.call("PATCH", `change-requests/${change.id}`, { attachmentFileIds: [] }, 400);
    const read = await f.call("GET", `change-requests/${change.id}`); assert.deepEqual(read.revisions[0].attachmentFileIds, [proof.id]);
    assert.equal(read.comments.length, 2); assert.equal(read.comments.find((c: { id: string }) => c.id === comment.id).attachments[0].fileId, proof.id);
    f.state.grants = { comments: ["post"] }; await f.call("POST", `change-requests/${change.id}/comments`, { body: "Denied" }, 403);
    await f.call("GET", `/files/${proof.id}/url`, undefined, 403);
  } finally { await f.close(); }
});

test("invoice vendor phone persists; payable reads, detail, totals and exports require cost permission", { skip: needsDatabase }, async () => {
  const f = await buildFinanceTestApp();
  try {
    const invoice = await f.call("POST", "invoices", { vendorName: "Vendor", vendorPhone: "+2348001234567", trade: "Materials", amount: 350, direction: "payable" }, 201);
    assert.equal(invoice.vendorPhone, "+2348001234567");
    const receivable = await f.call("POST", "invoices", { vendorName: "Employer", trade: "Progress", amount: 500, direction: "receivable" }, 201);
    const page = await f.call("GET", "invoices?page=1&pageSize=1"); assert.equal(page.total, 2);
    f.state.grants = { finances: ["view", "manage"] };
    assert.deepEqual((await f.call("GET", "invoices")).map((i: { id: string }) => i.id), [receivable.id]);
    await f.call("GET", `invoices/${invoice.id}`, undefined, 403);
    await f.call("GET", `invoices/${invoice.id}/pdf`, undefined, 403);
    const csv = await f.call("GET", "invoices/export.csv"); assert.ok(!csv.includes("Materials")); assert.ok(csv.includes("Employer"));
    const counts = await f.call("GET", "invoices/summary"); assert.equal(counts.outstanding, 0);
    f.state.grants = {}; await f.call("GET", "invoices/summary", undefined, 403);
  } finally { await f.close(); }
});
