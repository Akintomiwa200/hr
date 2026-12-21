"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Save,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { notify, readApiError } from "@/lib/toast";
import {
  INVOICE_STATUSES,
  formatLedgerMoney,
  ledgerStatusClass,
  ledgerStatusLabel,
} from "@/lib/billing-ledger";

type Props = {
  invoice: {
    id: string;
    companyId: string;
    invoiceNumber: string;
    amount: number;
    currency: string;
    status: string;
    issuedAt: string;
    dueAt: string | null;
    paidAt: string | null;
    reference: string | null;
    description: string | null;
    billingEmail: string | null;
  };
  balance: number;
};

const fieldClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12.5px] text-gray-900 outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/20";

export function InvoiceDetailActions({ invoice, balance }: Props) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(invoice.amount));
  const [status, setStatus] = useState(invoice.status);
  const [dueAt, setDueAt] = useState(invoice.dueAt ? new Date(invoice.dueAt).toISOString().slice(0, 10) : "");
  const [reference, setReference] = useState(invoice.reference ?? "");
  const [description, setDescription] = useState(invoice.description ?? "");
  const [billingEmail, setBillingEmail] = useState(invoice.billingEmail ?? "");
  const [paymentAmount, setPaymentAmount] = useState(String(balance > 0 ? balance : invoice.amount));
  const [paymentReference, setPaymentReference] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<boolean>) {
    setBusy(key);
    try {
      await fn();
    } catch {
      notify.error("Request failed");
    } finally {
      setBusy(null);
    }
  }

  async function patch(body: Record<string, unknown>, success: string) {
    const res = await fetch(`/api/admin/ledger/invoices/${invoice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      notify.error(await readApiError(res, "Update failed"));
      return false;
    }
    notify.success(success);
    router.refresh();
    return true;
  }

  async function save() {
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notify.error("Enter a positive invoice amount");
      return;
    }
    await run("save", () =>
      patch(
        {
          amount: numeric,
          status,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
          reference,
          description,
          billingEmail,
        },
        "Invoice updated"
      )
    );
  }

  async function quickStatus(next: string) {
    await run(next, () => patch({ status: next }, `Invoice marked ${ledgerStatusLabel(next).toLowerCase()}`));
  }

  async function recordPayment(event: React.FormEvent) {
    event.preventDefault();
    const numeric = Number(paymentAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notify.error("Enter a positive payment amount");
      return;
    }
    await run("payment", async () => {
      const res = await fetch("/api/admin/ledger/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: invoice.companyId,
          invoiceId: invoice.id,
          amount: numeric,
          currency: invoice.currency,
          type: "PAYMENT",
          status: "COMPLETED",
          provider: "manual",
          method: "ledger payment",
          reference: paymentReference,
          description: `Payment against ${invoice.invoiceNumber}`,
        }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, "Could not record payment"));
        return false;
      }
      notify.success("Payment recorded");
      setPaymentAmount("");
      setPaymentReference("");
      router.refresh();
      return true;
    });
  }

  async function removeInvoice() {
    if (!window.confirm(`Delete ${invoice.invoiceNumber}? This cannot be undone.`)) return;
    await run("delete", async () => {
      const res = await fetch(`/api/admin/ledger/invoices/${invoice.id}`, { method: "DELETE" });
      if (!res.ok) {
        notify.error(await readApiError(res, "Could not delete invoice"));
        return false;
      }
      notify.success("Invoice deleted");
      router.push("/admin/control/ledger");
      router.refresh();
      return true;
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-gray-900">Invoice controls</h2>
            <p className="mt-1 text-[12px] text-gray-500">Adjust the amount, dates, and billing state.</p>
          </div>
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(status)}`}>
            {ledgerStatusLabel(status)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Amount</span>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} disabled={!!busy} className={fieldClass}>
              {INVOICE_STATUSES.map((entry) => <option key={entry} value={entry}>{ledgerStatusLabel(entry)}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Due date</span>
            <input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Reference</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} disabled={!!busy} className={fieldClass} placeholder="Gateway / receipt ref" />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Billing email</span>
            <input type="email" value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} disabled={!!busy} className={fieldClass} placeholder="billing@company.com" />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} disabled={!!busy} rows={3} className={fieldClass} placeholder="What this invoice covers" />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={save} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0] disabled:opacity-60">
            {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save changes
          </button>
          {status !== "PAID" && (
            <button type="button" onClick={() => quickStatus("PAID")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-3.5 py-2 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60">
              <CheckCircle2 className="h-3.5 w-3.5" /> Mark paid
            </button>
          )}
          {status !== "SENT" && (
            <button type="button" onClick={() => quickStatus("SENT")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-amber-200 px-3.5 py-2 text-[12px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-60">
              <Send className="h-3.5 w-3.5" /> Mark sent
            </button>
          )}
          {status !== "VOID" && (
            <button type="button" onClick={() => quickStatus("VOID")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3.5 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
              <XCircle className="h-3.5 w-3.5" /> Void
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <h2 className="text-[13px] font-semibold text-gray-900">Record a payment</h2>
        <p className="mt-1 text-[12px] text-gray-500">
          Adds a linked transaction to the ledger. Outstanding balance: {formatLedgerMoney(balance, invoice.currency)}.
        </p>
        <form onSubmit={recordPayment} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Amount</span>
            <input type="number" min="0" step="0.01" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Reference (optional)</span>
            <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} disabled={!!busy} className={fieldClass} placeholder="Receipt or gateway ref" />
          </label>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
            <button type="submit" disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              {busy === "payment" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Record payment
            </button>
            <Link href={`/admin/companies/${invoice.companyId}/billing`} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-violet-700 hover:underline">
              Company billing <CreditCard className="h-3.5 w-3.5" />
            </Link>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-5">
        <h2 className="text-[13px] font-semibold text-rose-900">Danger zone</h2>
        <p className="mt-1 text-[12px] text-rose-700">
          Delete is only available when no transactions are linked to this invoice. Void it instead to keep the record.
        </p>
        <button type="button" onClick={removeInvoice} disabled={!!busy} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
          {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Delete invoice
        </button>
      </div>
    </div>
  );
}
