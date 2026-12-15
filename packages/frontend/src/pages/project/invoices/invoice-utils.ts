import { type Invoice, type InvoiceInput } from "@/hooks/use-invoices";
import { type UpsertInvoiceValues } from "@/components/molecules/upsert-invoice-dialog";

export function toInput(values: UpsertInvoiceValues): InvoiceInput {
  return {
    vendorName: values.vendorName,
    vendorPhone: values.vendorPhone.trim() || null,
    trade: values.trade,
    number: values.number || undefined,
    direction: values.direction,
    counterparty: values.vendorName || null,
    contractId: values.contractId || undefined,
    invoiceType: values.invoiceType,
    currency: values.currency || undefined,
    vatRate: values.vatRate === "" ? undefined : Number(values.vatRate),
    whtRate: values.whtRate === "" ? undefined : Number(values.whtRate),
    retentionRate: values.retentionRate === "" ? undefined : Number(values.retentionRate),
    issueDate: values.issueDate || undefined,
    dueDate: values.dueDate || undefined,
    paymentTerms: values.paymentTerms || undefined,
    paymentInstructions: values.paymentInstructions || undefined,
    recipientEmail: values.recipientEmail || undefined,
    notes: values.notes || undefined,
    lineItems: values.lineItems
      .filter((li) => li.description.trim().length > 0)
      .map((li) => ({
        description: li.description.trim(),
        quantity: li.quantity === "" ? undefined : Number(li.quantity),
        unit: li.unit || undefined,
        unitRate: li.unitRate === "" ? undefined : Number(li.unitRate),
      })),
  };
}

export function toValues(invoice: Invoice): UpsertInvoiceValues {
  return {
    vendorName: invoice.counterparty ?? invoice.vendorName,
    vendorPhone: invoice.vendorPhone ?? "",
    trade: invoice.trade,
    number: invoice.number ?? "",
    direction: invoice.direction ?? "payable",
    contractId: invoice.contractId ?? "",
    invoiceType: invoice.invoiceType,
    currency: invoice.currency,
    vatRate: String(invoice.vatRate ?? ""),
    whtRate: String(invoice.whtRate ?? ""),
    retentionRate: String(invoice.retentionRate ?? ""),
    issueDate: invoice.issueDate ?? "",
    dueDate: invoice.dueDate ?? "",
    paymentTerms: invoice.paymentTerms ?? "",
    paymentInstructions: invoice.paymentInstructions ?? "",
    recipientEmail: invoice.recipientEmail ?? "",
    notes: invoice.notes ?? "",
    lineItems:
      invoice.lineItems.length > 0
        ? invoice.lineItems.map((li) => ({
            description: li.description,
            quantity: String(li.quantity),
            unit: li.unit ?? "",
            unitRate: String(li.unitRate),
          }))
        : [{ description: "", quantity: "1", unit: "", unitRate: "" }],
  };
}
