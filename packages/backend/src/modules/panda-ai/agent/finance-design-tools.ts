import { financesRepository } from "../../finances/repository.ts";
import { financesService } from "../../finances/service.ts";
import { stageCostsService } from "../../finances/stage-costs.ts";
import { filesRepository } from "../../files/repository.ts";
import { filesService } from "../../files/service.ts";
import { purchaseOrdersRepository } from "../../purchase-orders/repository.ts";
import { purchaseOrdersService } from "../../purchase-orders/service.ts";
import { customCategoriesRepository, transactionsRepository } from "../../transactions/repository.ts";
import { transactionsService } from "../../transactions/service.ts";
import { changeRequestsRepository } from "../../change-requests/repository.ts";
import { changeRequestsService } from "../../change-requests/service.ts";
import { canRead } from "./tool-permissions.ts";
import type { AgentTool } from "./tool-helpers.ts";
import type { ToolContext } from "./tools.ts";

export function callerTransactions(ctx: ToolContext) {
  return transactionsRepository(ctx.db, canRead(ctx, "finances", "viewAllExpenses") ? undefined : ctx.caller.user.id);
}
function expenses(ctx: ToolContext) { return transactionsService(callerTransactions(ctx), customCategoriesRepository(ctx.db)); }
const org = (ctx: ToolContext) => ctx.caller.project.organizationId ?? ctx.caller.project.ownerId ?? ctx.projectId;
const text = (value: unknown) => typeof value === "string" ? value.trim() || undefined : undefined;

// shortcut: replace legacy finance readers at the existing execution gate; remove their old bodies when tools.ts is split.
export function canonicalFinanceReader(name: string): AgentTool["run"] | undefined {
  if (name === "list_transactions") return async (ctx, args) => {
    const filters = { category: text(args.category), from: text(args.from), to: text(args.to) };
    const service = expenses(ctx), limit = typeof args.limit === "number" ? Math.max(1, Math.min(500, Math.trunc(args.limit))) : 200;
    const [rows, totals] = await Promise.all([service.list(ctx.projectId, org(ctx), filters), service.analytics(ctx.projectId, org(ctx), filters)]);
    return { output: { transactions: rows.slice(0, limit), totals, visibility: canRead(ctx, "finances", "viewAllExpenses") ? "all permitted expenses" : "expenses logged by the caller" } };
  };
  if (name === "get_transaction_summary") return async (ctx) => {
    const service = expenses(ctx), [totals, rows] = await Promise.all([service.analytics(ctx.projectId, org(ctx)), service.list(ctx.projectId, org(ctx))]);
    return { output: { ...totals, recentTransactions: rows.slice(0, 15), visibility: canRead(ctx, "finances", "viewAllExpenses") ? "all permitted expenses" : "expenses logged by the caller" } };
  };
  if (name === "get_purchase_orders") return async (ctx) => ({ output: await purchaseOrdersService(purchaseOrdersRepository(ctx.db), { files: filesService(filesRepository(ctx.db)) }).listByProject(ctx.projectId) });
  if (name === "get_finances") return async (ctx) => {
    const finances = financesRepository(ctx.db), costs = canRead(ctx, "finances", "viewCosts");
    const [position, stageCosts] = await Promise.all([
      financesService(finances).getByProject(ctx.projectId, costs),
      costs && canRead(ctx, "stages", "view") ? stageCostsService({ finances, transactions: callerTransactions(ctx), purchaseOrders: purchaseOrdersRepository(ctx.db) }).byProject(ctx.projectId) : Promise.resolve({ stages: [] }),
    ]);
    return { output: { ...position, costByStage: stageCosts.stages } };
  };
  if (name === "get_change_requests") return async (ctx) => ({ output: await changeRequestsService(changeRequestsRepository(ctx.db), { files: filesService(filesRepository(ctx.db)) }).list(ctx.projectId, { page: 1, pageSize: 100 }) });
}
