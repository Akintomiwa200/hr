"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ChevronRight,
  CircleDollarSign,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  ReceiptText,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { notify, readApiError } from "@/lib/toast";
import {
  INVOICE_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  formatLedgerDate,
  formatLedgerMoney,
  ledgerStatusClass,
  ledgerStatusLabel,
} from "@/lib/billing-ledger";

export type LedgerInvoiceRow = {
  id: string;
  invoiceNumber: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  amount: number;
  currency: string;
  status: string;
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  reference: string | null;
  description: string | null;
  transactionCount: number;
};

export type LedgerTransactionRow = {
  id: string;
  reference: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  amount: number;
  currency: string;
  type: string;
  status: string;
  provider: string;
  method: string | null;
  happenedAt: string;
  description: string | null;
};

type Props = {
  companies: Array<{ id: string; name: string; slug: string; billingEmail: string | null; email: string | null }>;
  invoices: LedgerInvoiceRow[];
  transactions: LedgerTransactionRow[];
};

const fieldClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12.5px] text-gray-900 outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/20";
const filterClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[12.5px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-500/25";

export function BillingLedgerModule({ companies, invoices: initialInvoices, transactions: initialTransactions }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"invoices" | "transactions">("invoices");
  const [invoices, setInvoices] = useState(initialInvoices);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [sort, setSort] = useState<"newest" | "oldest" | "amount">("newest");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [showCreateTransaction, setShowCreateTransaction] = useState(false);

  const [invoiceForm, setInvoiceForm] = useState({
    companyId: companies[0]?.id ?? "",
    amount: "",
    currency: "NGN",
    status: "DRAFT",
    issuedAt: new Date().toISOString().slice(0, 10),
    dueAt: "",
    description: "",
    reference: "",
  });
  const [transactionForm, setTransactionForm] = useState({
    companyId: companies[0]?.id ?? "",
    invoiceId: "",
    amount: "",
    currency: "NGN",
    type: "PAYMENT",
    status: "COMPLETED",
    provider: "manual",
    method: "",
    happenedAt: new Date().toISOString().slice(0, 10),
    description: "",
  });

  const visibleInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices
      .filter((row) => {
        if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
        if (companyFilter !== "ALL" && row.companyId !== companyFilter) return false;
        if (!q) return true;
        return (
          row.invoiceNumber.toLowerCase().includes(q) ||
          row.companyName.toLowerCase().includes(q) ||
          row.companySlug.toLowerCase().includes(q) ||
          (row.reference ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sort === "amount") return b.amount - a.amount;
        const delta = new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime();
        return sort === "newest" ? delta : -delta;
      });
  }, [invoices, query, statusFilter, companyFilter, sort]);

  const visibleTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((row) => {
        if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
        if (companyFilter !== "ALL" && row.companyId !== companyFilter) return false;
        if (!q) return true;
        return (
          row.reference.toLowerCase().includes(q) ||
          row.companyName.toLowerCase().includes(q) ||
          row.companySlug.toLowerCase().includes(q) ||
          (row.invoiceNumber ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sort === "amount") return b.amount - a.amount;
        const delta = new Date(b.happenedAt).getTime() - new Date(a.happenedAt).getTime();
        return sort === "newest" ? delta : -delta;
      });
  }, [transactions, query, statusFilter, companyFilter, sort]);

  const currentStatuses = tab === "invoices" ? INVOICE_STATUSES : TRANSACTION_STATUSES;
  const hasFilters = query || statusFilter !== "ALL" || companyFilter !== "ALL" || sort !== "newest";

  async function postJson(url: string, body: Record<string, unknown>, success: string) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      notify.error(await readApiError(res, "Request failed"));
      return null;
    }
    notify.success(success);
    router.refresh();
    return res.json().catch(() => ({}));
  }

  async function patchJson(id: string, body: Record<string, unknown>, kind: "invoices" | "transactions", success: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/ledger/${kind}/${id}`, {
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
    } catch {
      notify.error("Update failed");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function createInvoice(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(invoiceForm.amount);
    if (!invoiceForm.companyId || !Number.isFinite(amount) || amount <= 0) {
      notify.error("Select a company and enter a positive amount");
      return;
    }
    const data = await postJson(
      "/api/admin/ledger/invoices",
      {
        companyId: invoiceForm.companyId,
        amount,
        currency: invoiceForm.currency,
        status: invoiceForm.status,
        issuedAt: invoiceForm.issuedAt ? new Date(invoiceForm.issuedAt).toISOString() : undefined,
        dueAt: invoiceForm.dueAt ? new Date(invoiceForm.dueAt).toISOString() : null,
        description: invoiceForm.description,
        reference: invoiceForm.reference,
      },
      "Invoice created"
    );
    if (data?.invoice) {
      const row = data.invoice as Record<string, any>;
      const company = companies.find((entry) => entry.id === row.companyId);
      setInvoices((prev) => [
        {
          id: row.id,
          invoiceNumber: row.invoiceNumber,
          companyId: row.companyId,
          companyName: company?.name ?? row.company?.name ?? "Company",
          companySlug: company?.slug ?? row.company?.slug ?? "",
          amount: row.amount,
          currency: row.currency,
          status: row.status,
          issuedAt: row.issuedAt,
          dueAt: row.dueAt,
          paidAt: row.paidAt,
          reference: row.reference,
          description: row.description,
          transactionCount: 0,
        },
        ...prev,
      ]);
      setShowCreateInvoice(false);
      setInvoiceForm((form) => ({ ...form, amount: "", description: "", reference: "", dueAt: "" }));
    }
  }

  async function createTransaction(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(transactionForm.amount);
    if (!transactionForm.companyId || !Number.isFinite(amount) || amount <= 0) {
      notify.error("Select a company and enter a positive amount");
      return;
    }
    const data = await postJson(
      "/api/admin/ledger/transactions",
      {
        companyId: transactionForm.companyId,
        invoiceId: transactionForm.invoiceId || null,
        amount,
        currency: transactionForm.currency,
        type: transactionForm.type,
        status: transactionForm.status,
        provider: transactionForm.provider,
        method: transactionForm.method,
        happenedAt: transactionForm.happenedAt ? new Date(transactionForm.happenedAt).toISOString() : undefined,
        description: transactionForm.description,
      },
      "Transaction recorded"
    );
    if (data?.transaction) {
      const row = data.transaction as Record<string, any>;
      const company = companies.find((entry) => entry.id === row.companyId);
      setTransactions((prev) => [
        {
          id: row.id,
          reference: row.reference,
          companyId: row.companyId,
          companyName: company?.name ?? row.company?.name ?? "Company",
          companySlug: company?.slug ?? row.company?.slug ?? "",
          invoiceId: row.invoiceId,
          invoiceNumber: row.invoice?.invoiceNumber ?? null,
          amount: row.amount,
          currency: row.currency,
          type: row.type,
          status: row.status,
          provider: row.provider,
          method: row.method,
          happenedAt: row.happenedAt,
          description: row.description,
        },
        ...prev,
      ]);
      setShowCreateTransaction(false);
      setTransactionForm((form) => ({ ...form, amount: "", description: "", invoiceId: "", method: "" }));
    }
  }

  function invoicesForCompany(companyId: string) {
    return invoices.filter((invoice) => invoice.companyId === companyId);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(["invoices", "transactions"] as const).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => { setTab(entry); setStatusFilter("ALL"); }}
            className={`rounded-xl px-4 py-2 text-[12.5px] font-semibold capitalize transition ${
              tab === entry
                ? "bg-[#7B61FF] text-white"
                : "border border-gray-200 bg-white text-gray-600 hover:border-violet-200 hover:text-violet-700"
            }`}
          >
            {entry}
            <span className={`ml-2 text-[11px] ${tab === entry ? "text-white/75" : "text-gray-400"}`}>
              {entry === "invoices" ? invoices.length : transactions.length}
            </span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-[13px] font-semibold text-gray-900">
              {tab === "invoices" ? "Invoice ledger" : "Transaction ledger"}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {tab === "invoices"
                ? "Open an invoice for full details, status changes, and linked payments."
                : "Open a transaction for reconciliation, refund, and audit details."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">LIVE</span>
            <button
              type="button"
              onClick={() => {
                if (tab === "invoices") {
                  setShowCreateTransaction(false);
                  setShowCreateInvoice((value) => !value);
                } else {
                  setShowCreateInvoice(false);
                  setShowCreateTransaction((value) => !value);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B61FF] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0]"
            >
              <Plus className="h-3.5 w-3.5" />
              {tab === "invoices" ? "New invoice" : "Record transaction"}
            </button>
          </div>
        </div>

        {showCreateInvoice && tab === "invoices" && (
          <form onSubmit={createInvoice} className="border-b border-gray-100 bg-violet-50/40 px-5 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Company</span>
                <select value={invoiceForm.companyId} onChange={(e) => setInvoiceForm({ ...invoiceForm, companyId: e.target.value })} className={fieldClass} required>
                  <option value="">Select company</option>
                  {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Amount</span>
                <input type="number" min="0" step="0.01" value={invoiceForm.amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })} className={fieldClass} placeholder="0.00" required />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Status</span>
                <select value={invoiceForm.status} onChange={(e) => setInvoiceForm({ ...invoiceForm, status: e.target.value })} className={fieldClass}>
                  {INVOICE_STATUSES.map((status) => <option key={status} value={status}>{ledgerStatusLabel(status)}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Currency</span>
                <select value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value })} className={fieldClass}>
                  <option value="NGN">NGN</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                  <option value="EUR">EUR</option>
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Issued</span>
                <input type="date" value={invoiceForm.issuedAt} onChange={(e) => setInvoiceForm({ ...invoiceForm, issuedAt: e.target.value })} className={fieldClass} />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Due</span>
                <input type="date" value={invoiceForm.dueAt} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueAt: e.target.value })} className={fieldClass} />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Reference</span>
                <input value={invoiceForm.reference} onChange={(e) => setInvoiceForm({ ...invoiceForm, reference: e.target.value })} className={fieldClass} placeholder="Gateway / receipt ref" />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Description</span>
                <input value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })} className={fieldClass} placeholder="e.g. Pro plan — December" />
              </label>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="submit" className="rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0]">Create invoice</button>
              <button type="button" onClick={() => setShowCreateInvoice(false)} className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-semibold text-gray-600">Cancel</button>
            </div>
          </form>
        )}

        {showCreateTransaction && tab === "transactions" && (
          <form onSubmit={createTransaction} className="border-b border-gray-100 bg-violet-50/40 px-5 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Company</span>
                <select value={transactionForm.companyId} onChange={(e) => setTransactionForm({ ...transactionForm, companyId: e.target.value, invoiceId: "" })} className={fieldClass} required>
                  <option value="">Select company</option>
                  {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Invoice</span>
                <select value={transactionForm.invoiceId} onChange={(e) => setTransactionForm({ ...transactionForm, invoiceId: e.target.value })} className={fieldClass}>
                  <option value="">No linked invoice</option>
                  {invoicesForCompany(transactionForm.companyId).map((invoice) => (
                    <option key={invoice.id} value={invoice.id}>{invoice.invoiceNumber} — {formatLedgerMoney(invoice.amount, invoice.currency)}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Amount</span>
                <input type="number" min="0" step="0.01" value={transactionForm.amount} onChange={(e) => setTransactionForm({ ...transactionForm, amount: e.target.value })} className={fieldClass} placeholder="0.00" required />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Type</span>
                <select value={transactionForm.type} onChange={(e) => setTransactionForm({ ...transactionForm, type: e.target.value })} className={fieldClass}>
                  {TRANSACTION_TYPES.map((type) => <option key={type} value={type}>{ledgerStatusLabel(type)}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Status</span>
                <select value={transactionForm.status} onChange={(e) => setTransactionForm({ ...transactionForm, status: e.target.value })} className={fieldClass}>
                  {TRANSACTION_STATUSES.map((status) => <option key={status} value={status}>{ledgerStatusLabel(status)}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Provider</span>
                <input value={transactionForm.provider} onChange={(e) => setTransactionForm({ ...transactionForm, provider: e.target.value })} className={fieldClass} placeholder="manual, selar, bank..." />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Method</span>
                <input value={transactionForm.method} onChange={(e) => setTransactionForm({ ...transactionForm, method: e.target.value })} className={fieldClass} placeholder="card, transfer..." />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Date</span>
                <input type="date" value={transactionForm.happenedAt} onChange={(e) => setTransactionForm({ ...transactionForm, happenedAt: e.target.value })} className={fieldClass} />
              </label>
              <label className="space-y-1.5 sm:col-span-2 xl:col-span-4">
                <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Description</span>
                <input value={transactionForm.description} onChange={(e) => setTransactionForm({ ...transactionForm, description: e.target.value })} className={fieldClass} placeholder="Reconciliation note" />
              </label>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="submit" className="rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0]">Record transaction</button>
              <button type="button" onClick={() => setShowCreateTransaction(false)} className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-semibold text-gray-600">Cancel</button>
            </div>
          </form>
        )}

        <div className="flex flex-col gap-2 border-b border-gray-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "invoices" ? "Search invoice, company, reference..." : "Search reference, company, invoice..."}
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-[12.5px] placeholder:text-gray-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={filterClass} aria-label="Filter by status">
              <option value="ALL">All statuses</option>
              {currentStatuses.map((status) => <option key={status} value={status}>{ledgerStatusLabel(status)}</option>)}
            </select>
            <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)} className={filterClass} aria-label="Filter by company">
              <option value="ALL">All companies</option>
              {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => setSort((s) => (s === "newest" ? "oldest" : s === "oldest" ? "amount" : "newest"))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-600 hover:bg-gray-50"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sort === "newest" ? "Newest" : sort === "oldest" ? "Oldest" : "Amount"}
            </button>
            {hasFilters && (
              <button type="button" onClick={() => { setQuery(""); setStatusFilter("ALL"); setCompanyFilter("ALL"); setSort("newest"); }} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-500 hover:bg-gray-50">
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        {tab === "invoices" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-400">
                  <th className="px-5 py-3 font-semibold">Invoice</th>
                  <th className="px-5 py-3 font-semibold">Company</th>
                  <th className="px-5 py-3 font-semibold">Amount</th>
                  <th className="px-5 py-3 font-semibold">Issued / due</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Quick actions</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {visibleInvoices.map((row) => {
                  const busy = busyId === row.id;
                  return (
                    <tr key={row.id} className="group hover:bg-violet-50/30">
                      <td className="px-5 py-3">
                        <p className="font-mono text-[12px] font-semibold text-gray-900">{row.invoiceNumber}</p>
                        <p className="mt-0.5 text-[11px] text-gray-400">{row.reference ?? "No reference"}</p>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/admin/control/ledger/invoices/${row.id}`} className="text-[12.5px] font-medium text-gray-900 hover:text-violet-700">{row.companyName}</Link>
                        <p className="text-[11px] text-gray-500">{row.companySlug}</p>
                      </td>
                      <td className="px-5 py-3 text-[12.5px] font-semibold text-gray-900">{formatLedgerMoney(row.amount, row.currency)}</td>
                      <td className="px-5 py-3 text-[12px] text-gray-600">
                        <p>{formatLedgerDate(row.issuedAt)}</p>
                        <p className="text-[11px] text-gray-400">Due {formatLedgerDate(row.dueAt)}</p>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(row.status)}`}>{ledgerStatusLabel(row.status)}</span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {row.status !== "PAID" && (
                            <button type="button" disabled={busy} onClick={() => patchJson(row.id, { status: "PAID" }, "invoices", "Invoice marked paid")} className="rounded-lg border border-emerald-200 px-2 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">Mark paid</button>
                          )}
                          {row.status !== "SENT" && row.status !== "PAID" && (
                            <button type="button" disabled={busy} onClick={() => patchJson(row.id, { status: "SENT" }, "invoices", "Invoice marked sent")} className="rounded-lg border border-amber-200 px-2 py-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50">Mark sent</button>
                          )}
                          {row.status !== "VOID" && (
                            <button type="button" disabled={busy} onClick={() => patchJson(row.id, { status: "VOID" }, "invoices", "Invoice voided")} className="rounded-lg border border-rose-200 px-2 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50">Void</button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/admin/control/ledger/invoices/${row.id}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50">
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ChevronRight className="h-3.5 w-3.5" />} Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {visibleInvoices.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-gray-500">
                    {invoices.length === 0 ? "No invoices yet. Create one to start the ledger." : "No invoices match your filters."}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-400">
                  <th className="px-5 py-3 font-semibold">Reference</th>
                  <th className="px-5 py-3 font-semibold">Company</th>
                  <th className="px-5 py-3 font-semibold">Invoice</th>
                  <th className="px-5 py-3 font-semibold">Amount / type</th>
                  <th className="px-5 py-3 font-semibold">When</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {visibleTransactions.map((row) => {
                  const busy = busyId === row.id;
                  return (
                    <tr key={row.id} className="group hover:bg-violet-50/30">
                      <td className="px-5 py-3">
                        <p className="font-mono text-[11.5px] font-medium text-gray-900">{row.reference}</p>
                        <p className="text-[11px] text-gray-400">{row.provider}</p>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/admin/control/ledger/transactions/${row.id}`} className="text-[12.5px] font-medium text-gray-900 hover:text-violet-700">{row.companyName}</Link>
                        <p className="text-[11px] text-gray-500">{row.companySlug}</p>
                      </td>
                      <td className="px-5 py-3 text-[12px] text-gray-600">
                        {row.invoiceNumber ? (
                          <Link href={`/admin/control/ledger/invoices/${row.invoiceId}`} className="font-mono text-violet-700 hover:underline">{row.invoiceNumber}</Link>
                        ) : <span className="text-gray-400">Unlinked</span>}
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-[12.5px] font-semibold text-gray-900">{formatLedgerMoney(row.amount, row.currency)}</p>
                        <p className="text-[11px] text-gray-400">{ledgerStatusLabel(row.type)}</p>
                      </td>
                      <td className="px-5 py-3 text-[12px] text-gray-600">{formatLedgerDate(row.happenedAt)}</td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(row.status)}`}>{ledgerStatusLabel(row.status)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/admin/control/ledger/transactions/${row.id}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50">
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ChevronRight className="h-3.5 w-3.5" />} Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {visibleTransactions.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-gray-500">
                    {transactions.length === 0 ? "No transactions recorded yet." : "No transactions match your filters."}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-100 px-5 py-3 text-[11px] text-gray-400">
          Showing {tab === "invoices" ? visibleInvoices.length : visibleTransactions.length} of {tab === "invoices" ? invoices.length : transactions.length} {tab}. Use New invoice / Record transaction for quick entry; open Details for full controls.
        </div>
      </div>
    </div>
  );
}
