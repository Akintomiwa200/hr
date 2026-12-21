"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import { notify, readApiError } from "@/lib/toast";
import {
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  ledgerStatusClass,
  ledgerStatusLabel,
} from "@/lib/billing-ledger";

type Props = {
  transaction: {
    id: string;
    reference: string;
    companyId: string;
    invoiceId: string | null;
    amount: number;
    currency: string;
    type: string;
    status: string;
    provider: string;
    method: string | null;
    happenedAt: string;
    description: string | null;
    referenceNote: string | null;
  };
  invoices: Array<{ id: string; invoiceNumber: string; amount: number; currency: string }>;
};

const fieldClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12.5px] text-gray-900 outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/20";

export function TransactionDetailActions({ transaction, invoices }: Props) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(transaction.amount));
  const [type, setType] = useState(transaction.type);
  const [status, setStatus] = useState(transaction.status);
  const [provider, setProvider] = useState(transaction.provider);
  const [method, setMethod] = useState(transaction.method ?? "");
  const [invoiceId, setInvoiceId] = useState(transaction.invoiceId ?? "");
  const [reference, setReference] = useState(transaction.reference);
  const [happenedAt, setHappenedAt] = useState(new Date(transaction.happenedAt).toISOString().slice(0, 10));
  const [description, setDescription] = useState(transaction.description ?? "");
  const [referenceNote, setReferenceNote] = useState(transaction.referenceNote ?? "");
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
    const res = await fetch(`/api/admin/ledger/transactions/${transaction.id}`, {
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
      notify.error("Enter a positive transaction amount");
      return;
    }
    await run("save", () =>
      patch(
        {
          amount: numeric,
          type,
          status,
          provider,
          method,
          invoiceId: invoiceId || null,
          reference,
          happenedAt: happenedAt ? new Date(happenedAt).toISOString() : undefined,
          description,
          referenceNote,
        },
        "Transaction updated"
      )
    );
  }

  async function quickStatus(next: string) {
    await run(next, () => patch({ status: next }, `Transaction marked ${ledgerStatusLabel(next).toLowerCase()}`));
  }

  async function remove() {
    if (!window.confirm(`Delete ${transaction.reference}? This cannot be undone.`)) return;
    await run("delete", async () => {
      const res = await fetch(`/api/admin/ledger/transactions/${transaction.id}`, { method: "DELETE" });
      if (!res.ok) {
        notify.error(await readApiError(res, "Could not delete transaction"));
        return false;
      }
      notify.success("Transaction deleted");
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
            <h2 className="text-[13px] font-semibold text-gray-900">Transaction controls</h2>
            <p className="mt-1 text-[12px] text-gray-500">Reconcile this ledger entry and its invoice link.</p>
          </div>
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(status)}`}>
            {ledgerStatusLabel(status)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Reference</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Amount</span>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Type</span>
            <select value={type} onChange={(e) => setType(e.target.value)} disabled={!!busy} className={fieldClass}>
              {TRANSACTION_TYPES.map((entry) => <option key={entry} value={entry}>{ledgerStatusLabel(entry)}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} disabled={!!busy} className={fieldClass}>
              {TRANSACTION_STATUSES.map((entry) => <option key={entry} value={entry}>{ledgerStatusLabel(entry)}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Provider</span>
            <input value={provider} onChange={(e) => setProvider(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Method</span>
            <input value={method} onChange={(e) => setMethod(e.target.value)} disabled={!!busy} className={fieldClass} placeholder="card, transfer..." />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Date</span>
            <input type="date" value={happenedAt} onChange={(e) => setHappenedAt(e.target.value)} disabled={!!busy} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Linked invoice</span>
            <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} disabled={!!busy} className={fieldClass}>
              <option value="">No linked invoice</option>
              {invoices.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.invoiceNumber} — {invoice.amount.toLocaleString("en-NG")} {invoice.currency}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Reference note</span>
            <input value={referenceNote} onChange={(e) => setReferenceNote(e.target.value)} disabled={!!busy} className={fieldClass} placeholder="Bank narrative, gateway ID..." />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} disabled={!!busy} rows={3} className={fieldClass} />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={save} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0] disabled:opacity-60">
            {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save changes
          </button>
          {status !== "COMPLETED" && (
            <button type="button" onClick={() => quickStatus("COMPLETED")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-3.5 py-2 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60">
              <CheckCircle2 className="h-3.5 w-3.5" /> Mark completed
            </button>
          )}
          {status !== "REFUNDED" && (
            <button type="button" onClick={() => quickStatus("REFUNDED")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-amber-200 px-3.5 py-2 text-[12px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-60">
              <RotateCcw className="h-3.5 w-3.5" /> Mark refunded
            </button>
          )}
          {status !== "FAILED" && (
            <button type="button" onClick={() => quickStatus("FAILED")} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3.5 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
              <XCircle className="h-3.5 w-3.5" /> Mark failed
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-5">
        <h2 className="text-[13px] font-semibold text-rose-900">Danger zone</h2>
        <p className="mt-1 text-[12px] text-rose-700">
          Deleting removes this transaction from the ledger. Prefer a REFUNDED or FAILED status when you need to preserve history.
        </p>
        <button type="button" onClick={remove} disabled={!!busy} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
          {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Delete transaction
        </button>
      </div>
    </div>
  );
}
