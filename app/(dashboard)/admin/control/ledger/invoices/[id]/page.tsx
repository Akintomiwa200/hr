import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Building2,
  CalendarClock,
  CreditCard,
  ExternalLink,
  Mail,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { InvoiceDetailActions } from "@/components/admin/invoice-detail-actions";
import {
  formatLedgerDate,
  formatLedgerDateTime,
  formatLedgerMoney,
  invoiceBalance,
  invoicePaidAmount,
  ledgerStatusClass,
  ledgerStatusLabel,
} from "@/lib/billing-ledger";
import { requirePlatformAdmin } from "@/lib/platform-control";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          billingEmail: true,
          plan: true,
          subscriptionStatus: true,
        },
      },
      transactions: { orderBy: { happenedAt: "desc" } },
    },
  });
  if (!invoice) notFound();

  const paid = invoicePaidAmount(invoice.transactions);
  const balance = invoiceBalance(invoice, invoice.transactions);

  const details = [
    { label: "Invoice number", value: invoice.invoiceNumber },
    { label: "Company", value: invoice.company.name },
    { label: "Slug", value: invoice.company.slug },
    { label: "Plan", value: invoice.company.plan },
    { label: "Subscription", value: invoice.company.subscriptionStatus },
    { label: "Issued", value: formatLedgerDate(invoice.issuedAt) },
    { label: "Due", value: formatLedgerDate(invoice.dueAt) },
    { label: "Paid", value: formatLedgerDate(invoice.paidAt) },
    { label: "Reference", value: invoice.reference ?? "—" },
    { label: "Billing email", value: invoice.billingEmail ?? invoice.company.billingEmail ?? invoice.company.email ?? "—" },
    { label: "Created", value: formatLedgerDateTime(invoice.createdAt) },
    { label: "Updated", value: formatLedgerDateTime(invoice.updatedAt) },
  ];

  return (
    <div className="w-full space-y-5">
      <PageLiveRefresh types={["subscription_updated", "audit_updated", "dashboard_updated"]} />

      <Link
        href="/admin/control/ledger"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-gray-500 hover:text-[#7B61FF]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to invoices & transactions
      </Link>

      <PageHeader
        title={invoice.invoiceNumber}
        description={invoice.description ?? `Invoice for ${invoice.company.name}`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(invoice.status)}`}>
              {ledgerStatusLabel(invoice.status)}
            </span>
            <a
              href={`/admin/companies/${invoice.company.id}/billing`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
            >
              Company billing <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Invoice total" value={formatLedgerMoney(invoice.amount, invoice.currency)} icon={ReceiptText} />
        <StatCard label="Recorded payments" value={formatLedgerMoney(paid, invoice.currency)} icon={Wallet} trend="Completed payments" />
        <StatCard label="Outstanding" value={formatLedgerMoney(balance, invoice.currency)} icon={CreditCard} trend={balance > 0 ? "Needs follow-up" : "Settled"} />
        <StatCard label="Linked transactions" value={invoice.transactions.length} icon={Activity} trend="Refunds and adjustments included" />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Invoice details</h2>
                <p className="mt-1 text-[12px] text-gray-500">Who this invoice belongs to and when it is due.</p>
              </div>
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">LIVE</span>
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {details.map((detail) => (
                <div key={detail.label} className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-wide text-gray-400">{detail.label}</dt>
                  <dd className="mt-0.5 break-words text-[12.5px] font-medium text-gray-800">{detail.value}</dd>
                </div>
              ))}
            </dl>
            {invoice.description && (
              <div className="mt-4 rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Description</p>
                <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-gray-700">{invoice.description}</p>
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href={`/admin/companies/${invoice.company.id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <Building2 className="h-3.5 w-3.5" /> Open company
              </Link>
              {(invoice.billingEmail || invoice.company.billingEmail || invoice.company.email) && (
                <a
                  href={`mailto:${invoice.billingEmail ?? invoice.company.billingEmail ?? invoice.company.email ?? ""}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
                >
                  <Mail className="h-3.5 w-3.5" /> Email billing contact
                </a>
              )}
              <Link
                href={`/admin/control/dunning`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Collections
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <h2 className="text-[13px] font-semibold text-gray-900">Linked transactions</h2>
            <p className="mt-1 text-[12px] text-gray-500">Payments, refunds, and adjustments recorded against this invoice.</p>
            <div className="mt-4 overflow-hidden rounded-xl border border-gray-100">
              <table className="w-full text-left">
                <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Reference</th>
                    <th className="px-3 py-2 font-semibold">Type</th>
                    <th className="px-3 py-2 font-semibold">Amount</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {invoice.transactions.map((txn) => (
                    <tr key={txn.id} className="hover:bg-gray-50/60">
                      <td className="px-3 py-2">
                        <Link href={`/admin/control/ledger/transactions/${txn.id}`} className="font-mono text-[11px] font-medium text-violet-700 hover:underline">
                          {txn.reference}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-gray-600">{ledgerStatusLabel(txn.type)}</td>
                      <td className="px-3 py-2 text-[11.5px] font-medium text-gray-900">{formatLedgerMoney(txn.amount, txn.currency)}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${ledgerStatusClass(txn.status)}`}>
                          {ledgerStatusLabel(txn.status)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-gray-500">{formatLedgerDate(txn.happenedAt)}</td>
                    </tr>
                  ))}
                  {invoice.transactions.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-8 text-center text-[12px] text-gray-500">No transactions linked to this invoice.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="xl:col-span-2">
          <InvoiceDetailActions
            invoice={{
              id: invoice.id,
              companyId: invoice.companyId,
              invoiceNumber: invoice.invoiceNumber,
              amount: invoice.amount,
              currency: invoice.currency,
              status: invoice.status,
              issuedAt: invoice.issuedAt.toISOString(),
              dueAt: invoice.dueAt?.toISOString() ?? null,
              paidAt: invoice.paidAt?.toISOString() ?? null,
              reference: invoice.reference,
              description: invoice.description,
              billingEmail: invoice.billingEmail,
            }}
            balance={balance}
          />
        </div>
      </div>
    </div>
  );
}
