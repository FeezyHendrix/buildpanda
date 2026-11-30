import { useProtectedProjectQuery } from "./use-project-action";
import { useProtectedProjectMutation } from "./use-project-mutation";
import { useQueryClient } from "@tanstack/react-query";
import { invoicesApi, type InvoiceInput, type PayApplicationLineInput, type PaymentInput, type SendInvoiceInput } from "@/api/invoices";

export type {
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  InvoicePayment,
  InvoiceLineItem,
  InvoiceParty,
  Invoice,
  InvoiceLineItemInput,
  InvoiceInput,
  PaymentInput,
  SendInvoiceInput,
  InvoiceAllocation,
  PayApplicationLine,
  PayApplicationSummary,
  PayApplicationLineInput,
  InvoicePaymentsRow,
  InvoicePaymentsTotals,
  InvoicePaymentsResponse,
  InvoiceDirection,
  InvoiceEvent,
  InvoiceEventType,
  InvoiceCertificate,
} from "@/api/invoices";
export type {
  ExtractedInvoice, ExtractedInvoiceLineItem, ExtractedInvoiceParty,
  InvoiceScanResult, InvoiceDocumentKind, InvoiceScanConfidence,
} from "@/api/invoice-scan-types";
import { financeKeys, invoiceKeys, stageKeys } from "./query-keys";

/**
 * Certifying, paying or voiding an invoice moves the contract position, so
 * every invoice write refreshes the one money model alongside the register.
 */
function invalidateInvoiceAndPosition(
  queryClient: ReturnType<typeof useQueryClient>,
  projectId: string,
): void {
  queryClient.invalidateQueries({ queryKey: invoiceKeys.all(projectId) });
  queryClient.invalidateQueries({ queryKey: financeKeys.all(projectId) });
}

export function useProjectInvoices(projectId: string | undefined, stageId?: string) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: projectId
      ? invoiceKeys.list(projectId, stageId)
      : invoiceKeys.list("__none__"),
    queryFn: () => invoicesApi.list(projectId!, stageId),
    enabled: Boolean(projectId),
  });
}

export function useInvoiceDetail(projectId: string | undefined, invoiceId: string | undefined) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: projectId && invoiceId
      ? invoiceKeys.detail(projectId, invoiceId)
      : invoiceKeys.detail("__none__", "__none__"),
    queryFn: () => invoicesApi.detail(projectId!, invoiceId!),
    enabled: Boolean(projectId && invoiceId),
  });
}

/** Recorded invoice payments; consumers distinguish unavailable data from an empty ledger. */
export function useInvoicePayments(projectId: string | undefined) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: invoiceKeys.payments(projectId ?? "__none__"),
    queryFn: () => invoicesApi.payments(projectId!),
    enabled: Boolean(projectId),
    retry: false,
  });
}

interface CreateInvoiceVariables extends InvoiceInput {
  projectId: string;
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, ...body }: CreateInvoiceVariables) => invoicesApi.create(projectId, body),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

interface EditInvoiceVariables extends InvoiceInput {
  projectId: string;
  invoiceId: string;
}

export function useEditInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, invoiceId, ...patch }: EditInvoiceVariables) => invoicesApi.update(projectId, invoiceId, patch),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

interface DeleteInvoiceVariables {
  projectId: string;
  invoiceId: string;
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, invoiceId }: DeleteInvoiceVariables) => invoicesApi.delete(projectId, invoiceId),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

interface AddPaymentVariables extends PaymentInput {
  projectId: string;
  invoiceId: string;
}

export function useAddInvoicePayment() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeSignOff", {
    mutationFn: ({ projectId, invoiceId, ...body }: AddPaymentVariables) => invoicesApi.addPayment(projectId, invoiceId, body),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

interface DeletePaymentVariables {
  projectId: string;
  invoiceId: string;
  paymentId: string;
}

export function useDeleteInvoicePayment() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeSignOff", {
    mutationFn: ({ projectId, invoiceId, paymentId }: DeletePaymentVariables) => invoicesApi.deletePayment(projectId, invoiceId, paymentId),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

interface SendInvoiceVariables extends SendInvoiceInput {
  projectId: string;
  invoiceId: string;
}

export function useSendInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, invoiceId, ...body }: SendInvoiceVariables) => invoicesApi.send(projectId, invoiceId, body),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

/**
 * The interim-certificate structure for one invoice — previous certified, this
 * certificate, cumulative, and the deductions the contract terms produce. The
 * backend seeds it from the terms; the drawer never types these figures.
 */
export function useInvoiceCertificate(
  projectId: string | undefined,
  invoiceId: string | undefined,
  enabled = true,
) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: invoiceKeys.certificate(projectId ?? "__none__", invoiceId ?? "__none__"),
    queryFn: () => invoicesApi.certificate(projectId!, invoiceId!),
    enabled: Boolean(projectId && invoiceId) && enabled,
  });
}

/** Every status change on the certificate, with actor and reason. */
export function useInvoiceHistory(
  projectId: string | undefined,
  invoiceId: string | undefined,
  enabled = true,
) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: invoiceKeys.history(projectId ?? "__none__", invoiceId ?? "__none__"),
    queryFn: () => invoicesApi.history(projectId!, invoiceId!),
    enabled: Boolean(projectId && invoiceId) && enabled,
  });
}

/** Voiding keeps the certificate and its receipts on file and reverses its figures. */
export function useVoidInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeSignOff", {
    mutationFn: ({ projectId, invoiceId, reason }: { projectId: string; invoiceId: string; reason: string }) =>
      invoicesApi.void(projectId, invoiceId, reason),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

/** A client query is a formal dispute on a certificate: it always has a reason. */
export function useQueryInvoice() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeDispute", {
    mutationFn: ({ projectId, invoiceId, reason }: { projectId: string; invoiceId: string; reason: string }) =>
      invoicesApi.query(projectId, invoiceId, reason),
    onSuccess: (_data, { projectId }) => invalidateInvoiceAndPosition(queryClient, projectId),
  });
}

export function useInvoicePdf() {
  return useProtectedProjectMutation("financeRead", {
    mutationFn: ({ projectId, invoiceId }: { projectId: string; invoiceId: string }) => invoicesApi.pdf(projectId, invoiceId),
  });
}

export function useScanInvoice() {
  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, fileId }: { projectId: string; fileId: string }) => invoicesApi.scan(projectId, fileId),
  });
}



export function useInvoiceAllocations(projectId: string | undefined, invoiceId: string | undefined) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: [...invoiceKeys.list(projectId ?? "__none__"), invoiceId, "allocations"],
    queryFn: () => invoicesApi.getAllocations(projectId!, invoiceId!),
    enabled: Boolean(projectId && invoiceId),
  });
}

export function useSetInvoiceAllocations() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({ projectId, invoiceId, allocations }: { projectId: string; invoiceId: string; allocations: { budgetCategoryId: string; amount: number }[] }) => invoicesApi.setAllocations(projectId, invoiceId, allocations),
    onSuccess: (_data, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: invoiceKeys.list(projectId) });
      queryClient.invalidateQueries({ queryKey: ["projects", projectId, "budget"] });
    },
  });
}

export function usePayApplication(
  projectId: string | undefined,
  invoiceId: string | undefined,
) {
  return useProtectedProjectQuery(projectId, "financeRead", {
    queryKey: invoiceKeys.payApplication(
      projectId ?? "__none__",
      invoiceId ?? "__none__",
    ),
    queryFn: () => invoicesApi.payApplication(projectId!, invoiceId!),
    enabled: Boolean(projectId && invoiceId),
  });
}

export function useSetPayApplication() {
  const queryClient = useQueryClient();

  return useProtectedProjectMutation("financeManage", {
    mutationFn: ({
      projectId,
      invoiceId,
      lines,
      period,
    }: {
      projectId: string;
      invoiceId: string;
      lines: PayApplicationLineInput[];
      /** Billing-sheet month this application invoices; flags it billed. */
      period?: string;
    }) => invoicesApi.setPayApplication(projectId, invoiceId, lines, period),
    onSuccess: (_data, { projectId, invoiceId, period }) => {
      queryClient.invalidateQueries({
        queryKey: invoiceKeys.payApplication(projectId, invoiceId),
      });
      queryClient.invalidateQueries({ queryKey: invoiceKeys.list(projectId) });
      if (period) queryClient.invalidateQueries({ queryKey: stageKeys.all(projectId) });
    },
  });
}
