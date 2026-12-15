import { config } from "../../config/index.ts";
import { Money } from "../../lib/money.ts";
import type { Invoice } from "./types.ts";
export function invoiceSummary(invoices: Invoice[], today = new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())) {
  const active = invoices.filter((invoice) => !invoice.voidedAt), month = today.slice(0, 7);
  return {
    outstanding: Money.sum(active.filter((i) => !["Draft", "Submitted"].includes(i.workflowStatus)).map((i) => i.balanceDue)).round(2).toNumber(),
    pendingApproval: Money.sum(active.filter((i) => i.workflowStatus === "Submitted").map((i) => i.totalInvoiced)).round(2).toNumber(),
    overdue: Money.sum(active.filter((i) => i.status === "Overdue").map((i) => i.balanceDue)).round(2).toNumber(),
    paidThisMonth: Money.sum(active.flatMap((i) => i.payments).filter((payment) => !payment.credit && payment.paidAt?.slice(0, 7) === month).map((payment) => payment.amount)).round(2).toNumber(),
  };
}
