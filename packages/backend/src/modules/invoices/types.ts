export const INVOICE_TYPES = [
  "progress",
  "final",
  "variation",
  "vendor",
  "material",
  // The mobilisation advance is its own certificate; recovery is deducted from
  // later progress certificates, never from this one.
  "advance",
] as const;

/**
 * Which way the certificate points. `receivable` is what WE certify to the
 * employer (progress, final, variation, advance) and is the only direction
 * that feeds the contract waterfall; `payable` is what a vendor bills us.
 */
/** Derived (API) statuses: the workflow ladder plus the payment states derived from recorded payments. */
export const INVOICE_STATUSES = ["Draft", "Sent", "Queried", "Approved", "PartiallyPaid", "Paid", "Overdue", "Void"] as const;
/** Workflow statuses a client may set; "Submitted" is the stored spelling of "Sent". */
export const INVOICE_WORKFLOW_STATUSES = ["Draft", "Sent", "Submitted", "Queried", "Approved"] as const;
export const PAYMENT_METHODS = ["Bank Transfer", "Cash", "Card", "Cheque", "Other"] as const;

export type InvoiceType = (typeof INVOICE_TYPES)[number];

// The certificate side — direction, the status-change trail and the
// interim-certificate structure — lives in certificate-types.ts; re-exported so
// every importer keeps one import site.
export * from "./certificate-types.ts";
import type { InvoiceDirection, InvoiceEvent } from "./certificate-types.ts";
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type StoredInvoiceStatus = (typeof INVOICE_WORKFLOW_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface InvoicePartyBank {
  accountName: string | null;
  accountNumber: string | null;
  bankName: string | null;
}

export interface InvoiceParty {
  name: string | null;
  address: string | null;
  tin: string | null;
  firsNumber: string | null;
  email: string | null;
  bank: InvoicePartyBank;
}

export interface InvoicePayment {
  sourceFileId?: string | null;
  id: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string | null;
  note: string | null;
  /** An accepted overpayment, recorded as a credit rather than a receipt. */
  credit: boolean;
}

export interface InvoiceBudgetAllocation {
  budgetCategoryId: string;
  amount: number;
}

export interface InvoiceLineItem {
  id: string;
  position: number;
  description: string;
  quantity: number;
  unit: string | null;
  unitRate: number;
  amount: number;
  budgetCategoryId: string | null;
  isVariation: boolean;
}

export interface Invoice {
  id: string;
  invoiceType: InvoiceType;
  vendorName: string;
  vendorPhone?: string | null;
  trade: string;
  number: string | null;
  status: InvoiceStatus;
  workflowStatus: StoredInvoiceStatus;
  /** Workflow statuses this invoice may move to next (forward-only ladder). */
  nextStatuses: StoredInvoiceStatus[];
  direction: InvoiceDirection;
  /** The party on the other side of the certificate, whichever way it points. */
  counterparty: string | null;
  /** The contract this certificate bills against; the main contract by default. */
  contractId: string | null;
  advanceRecovery: number;
  voidedAt: string | null;
  voidReason: string | null;
  /** Days between the due date and the recorded receipt, when it was late. */
  paidLateDays: number | null;
  /** Days past due on an unpaid certificate. */
  overdueDays: number | null;
  /** The billing-sheet month (YYYY-MM) the pay application was raised for. */
  budgetMonth: string | null;
  currency: string;
  amount: number;
  retainagePercentage: number;
  vatRate: number;
  whtRate: number;
  retentionRate: number;
  subtotal: number;
  vatAmount: number;
  whtAmount: number;
  retentionAmount: number;
  totalInvoiced: number;
  netPayable: number;
  issueDate: string | null;
  dueDate: string | null;
  notes: string | null;
  fromParty: InvoiceParty | null;
  toParty: InvoiceParty | null;
  recipientEmail: string | null;
  ccEmails: string[];
  bccEmails: string[];
  poReferenceId: string | null;
  paymentClaimId: string | null;
  milestonePaymentId: string | null;
  contractReference: string | null;
  paymentTerms: string | null;
  paymentInstructions: string | null;
  coverNote: string | null;
  headerText: string | null;
  footerText: string | null;
  sentAt: string | null;
  sentTo: unknown | null;
  publicToken: string | null;
  viewedAt: string | null;
  pdfStorageKey: string | null;
  retainageAmount: number;
  payableAmount: number;
  amountPaid: number;
  balanceDue: number;
  lineItems: InvoiceLineItem[];
  payments: InvoicePayment[];
  /** Every status change, with actor and reason. Empty until loaded. */
  history: InvoiceEvent[];
}

export interface InvoiceRow {
  id: string;
  project_id: string;
  invoice_type: InvoiceType;
  vendor_name: string;
  vendor_phone?: string | null;
  trade: string;
  number: string | null;
  status: StoredInvoiceStatus | InvoiceStatus;
  currency: string;
  amount: string;
  retainage_percentage: string;
  vat_rate: string | null;
  wht_rate: string | null;
  retention_rate: string | null;
  subtotal: string;
  vat_amount: string;
  wht_amount: string;
  retention_amount: string;
  total_invoiced: string;
  net_payable: string;
  issue_date: string | null;
  due_date: string | null;
  notes: string | null;
  from_party: InvoiceParty | null;
  to_party: InvoiceParty | null;
  recipient_email: string | null;
  cc_emails: string[] | null;
  bcc_emails: string[] | null;
  po_reference_id: string | null;
  payment_claim_id: string | null;
  milestone_payment_id: string | null;
  contract_reference: string | null;
  payment_terms: string | null;
  payment_instructions: string | null;
  cover_note: string | null;
  header_text: string | null;
  footer_text: string | null;
  source_file_id: string | null;
  sent_at: string | null;
  sent_to: unknown | null;
  public_token: string | null;
  viewed_at: string | null;
  pdf_storage_key: string | null;
  billing_period: string | null;
  contract_id: string | null;
  direction: InvoiceDirection;
  counterparty: string | null;
  advance_recovery: string | null;
  voided_at: Date | string | null;
  voided_by_id: string | null;
  void_reason: string | null;
  created_at: Date | string;
}

export interface InvoiceLineItemRow {
  id: string;
  invoice_id: string;
  position: number;
  description: string;
  quantity: string;
  unit: string | null;
  unit_rate: string;
  amount: string;
  budget_category_id: string | null;
  is_variation: boolean;
  created_at: Date | string;
}

export interface InvoicePaymentRow {
  source_file_id?: string | null;
  id: string;
  invoice_id: string;
  amount: string;
  method: PaymentMethod;
  paid_at: string | null;
  note: string | null;
  credit: boolean;
  recorded_by_id: string | null;
  created_at: Date | string;
}

export interface InvoiceStageLineRow {
  id: string;
  project_id: string;
  invoice_id: string;
  stage_id: string;
  scheduled_value: string;
  this_period: string;
  stored_materials: string;
  retained: string;
  sort_order: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface PayApplicationLineInput {
  stageId: string;
  thisPeriod: number;
  storedMaterials?: number;
  retained?: number;
}

export interface PayApplicationLine {
  stageId: string;
  stageName: string;
  scheduledValue: number;
  priorBilled: number;
  thisPeriod: number;
  storedMaterials: number;
  totalCompleted: number;
  percentComplete: number;
  balanceToFinish: number;
  retained: number;
  currentPaymentDue: number;
}

export interface PayApplicationSummary {
  lines: PayApplicationLine[];
  scheduledTotal: number;
  priorBilledTotal: number;
  thisPeriodTotal: number;
  storedMaterialsTotal: number;
  totalCompleted: number;
  balanceToFinish: number;
  retainedTotal: number;
  currentPaymentDue: number;
}

export interface InvoicePartyInput {
  name?: string | null;
  address?: string | null;
  tin?: string | null;
  firsNumber?: string | null;
  email?: string | null;
  bank?: {
    accountName?: string | null;
    accountNumber?: string | null;
    bankName?: string | null;
  } | null;
}

export interface InvoiceLineItemInput {
  description: string;
  quantity?: number;
  unit?: string;
  unitRate?: number;
  budgetCategoryId?: string;
  isVariation?: boolean;
}

export interface CreateInvoiceInput {
  direction?: InvoiceDirection;
  counterparty?: string | null;
  contractId?: string | null;
  vendorName: string;
  vendorPhone?: string | null;
  trade: string;
  number?: string;
  status?: StoredInvoiceStatus;
  amount?: number;
  retainagePercentage?: number;
  invoiceType?: InvoiceType;
  currency?: string;
  vatRate?: number;
  whtRate?: number;
  retentionRate?: number;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
  fromParty?: InvoicePartyInput | null;
  toParty?: InvoicePartyInput | null;
  recipientEmail?: string;
  ccEmails?: string[];
  bccEmails?: string[];
  poReferenceId?: string;
  paymentClaimId?: string;
  milestonePaymentId?: string;
  contractReference?: string;
  paymentTerms?: string;
  paymentInstructions?: string;
  coverNote?: string;
  headerText?: string;
  footerText?: string;
  sourceFileId?: string;
  lineItems?: InvoiceLineItemInput[];
}

export interface EditInvoiceInput {
  direction?: InvoiceDirection;
  counterparty?: string | null;
  contractId?: string | null;
  vendorName?: string;
  vendorPhone?: string | null;
  trade?: string;
  number?: string;
  status?: StoredInvoiceStatus;
  amount?: number;
  retainagePercentage?: number;
  invoiceType?: InvoiceType;
  currency?: string;
  vatRate?: number;
  whtRate?: number;
  retentionRate?: number;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
  fromParty?: InvoicePartyInput | null;
  toParty?: InvoicePartyInput | null;
  recipientEmail?: string;
  ccEmails?: string[];
  bccEmails?: string[];
  poReferenceId?: string;
  paymentClaimId?: string;
  milestonePaymentId?: string;
  contractReference?: string;
  paymentTerms?: string;
  paymentInstructions?: string;
  coverNote?: string;
  headerText?: string;
  footerText?: string;
  lineItems?: InvoiceLineItemInput[];
}

export interface AddPaymentInput {
  sourceFileId?: string;
  amount: number;
  method?: PaymentMethod;
  paidAt?: string;
  note?: string;
  /** Accept a payment above the balance; it is recorded as a credit, with a note. */
  allowOverpayment?: boolean;
}

export interface VoidInvoiceInput {
  reason: string;
}

/** A client query on a certificate is a formal dispute and always has a reason. */
export interface QueryInvoiceInput {
  reason: string;
}

export interface SendInvoiceInput {
  recipientEmail: string;
  cc?: string[];
  bcc?: string[];
  coverNote?: string;
  headerText?: string;
  footerText?: string;
}

/** Parent row of the Payments tab: the invoice with its recorded payments nested. */
export interface InvoiceWithPayments {
  id: string;
  number: string | null;
  vendorName: string;
  vendorPhone?: string | null;
  invoiceType: InvoiceType;
  status: InvoiceStatus;
  workflowStatus: StoredInvoiceStatus;
  currency: string;
  issueDate: string | null;
  dueDate: string | null;
  budgetMonth: string | null;
  netPayable: number;
  amountPaid: number;
  balanceDue: number;
  direction: InvoiceDirection;
  counterparty: string | null;
  voidedAt: string | null;
  paidLateDays: number | null;
  overdueDays: number | null;
  payments: InvoicePayment[];
}

export interface InvoicePaymentsOverview {
  invoices: InvoiceWithPayments[];
  totals: { invoiced: number; paid: number; outstanding: number };
}
