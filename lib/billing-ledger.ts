/**
 * Shared helpers for the platform billing ledger. Kept free of server-only
 * imports so list pages, detail pages, and client controls can all use it.
 */

export const INVOICE_STATUSES = ["DRAFT", "SENT", "PAID", "OVERDUE", "VOID"] as const;
export const TRANSACTION_TYPES = ["PAYMENT", "REFUND", "ADJUSTMENT"] as const;
export const TRANSACTION_STATUSES = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function formatLedgerMoney(amount: number, currency = "NGN") {
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency} `;
  return `${symbol}${Math.abs(amount).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ledgerStatusClass(status: string) {
  const value = status.toUpperCase();
  if (["PAID", "COMPLETED", "SETTLED"].includes(value)) return "bg-emerald-50 text-emerald-700";
  if (["VOID", "FAILED", "REFUNDED", "OVERDUE", "CANCELLED"].includes(value))
    return "bg-rose-50 text-rose-700";
  if (["SENT", "PENDING", "DRAFT"].includes(value)) return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-600";
}

export function ledgerStatusLabel(value: string) {
  return value.replaceAll("_", " ");
}

export function formatLedgerDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatLedgerDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function makeInvoiceNumber(sequence: number, now = new Date()) {
  const year = now.getUTCFullYear();
  return `INV-${year}-${String(sequence).padStart(5, "0")}`;
}

export function makeTransactionReference(prefix: string, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  const random = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${stamp}-${random}`;
}

export function invoicePaidAmount(
  transactions: Array<{ amount: number; status: string; type: string }>
) {
  return transactions
    .filter((txn) => txn.type === "PAYMENT" && ["COMPLETED", "SETTLED"].includes(txn.status.toUpperCase()))
    .reduce((sum, txn) => sum + txn.amount, 0);
}

export function invoiceBalance(
  invoice: { amount: number },
  transactions: Array<{ amount: number; status: string; type: string }>
) {
  const paid = invoicePaidAmount(transactions);
  const refunded = transactions
    .filter((txn) => txn.type === "REFUND" && ["COMPLETED", "REFUNDED"].includes(txn.status.toUpperCase()))
    .reduce((sum, txn) => sum + txn.amount, 0);
  return Math.max(0, invoice.amount - paid + refunded);
}

export function isMoney(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function optionalText(value: unknown, max = 2000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}
