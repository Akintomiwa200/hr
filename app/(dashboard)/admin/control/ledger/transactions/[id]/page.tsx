import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CreditCard,
  ExternalLink,
  FileText,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { TransactionDetailActions } from "@/components/admin/transaction-detail-actions";
import {
  formatLedgerDateTime,
  formatLedgerMoney,
  ledgerStatusClass,
  ledgerStatusLabel,
} from "@/lib/billing-ledger";
import { requirePlatformAdmin } from "@/lib/platform-control";

export default async function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const [transaction, invoices] = await Promise.all([
    prisma.transaction.findUnique({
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
        invoice: { select: { id: true, invoiceNumber: true, amount: true, status: true, currency: true } },
      },
    }),
    prisma.invoice.findMany({
      orderBy: { issuedAt: "desc" },
      take: 200,
      select: { id: true, invoiceNumber: true, amount: true, currency: true, companyId: true },
    }),
  ]);
  if (!transaction) notFound();

  const companyInvoices = invoices.filter((invoice) => invoice.companyId === transaction.companyId);

  const details = [
    { label: "Reference", value: transaction.reference },
    { label: "Company", value: transaction.company.name },
    { label: "Slug", value: transaction.company.slug },
    { label: "Plan", value: transaction.company.plan },
    { label: "Subscription", value: transaction.company.subscriptionStatus },
    { label: "Type", value: ledgerStatusLabel(transaction.type) },
    { label: "Provider", value: transaction.provider },
    { label: "Method", value: transaction.method ?? "—" },
    { label: "Happened", value: formatLedgerDateTime(transaction.happenedAt) },
    { label: "Created", value: formatLedgerDateTime(transaction.createdAt) },
    { label: "Updated", value: formatLedgerDateTime(transaction.updatedAt) },
    {
      label: "Invoice",
      value: transaction.invoice?.invoiceNumber ?? "Unlinked",
    },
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
        title={transaction.reference}
        description={transaction.description ?? `${ledgerStatusLabel(transaction.type)} recorded for ${transaction.company.name}`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${ledgerStatusClass(transaction.status)}`}>
              {ledgerStatusLabel(transaction.status)}
            </span>
            <a
              href={`/admin/companies/${transaction.company.id}/billing`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
            >
              Company billing <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Amount" value={formatLedgerMoney(transaction.amount, transaction.currency)} icon={Wallet} />
        <StatCard label="Type" value={ledgerStatusLabel(transaction.type)} icon={ReceiptText} trend="Money direction" />
        <StatCard label="Provider" value={transaction.provider} icon={CreditCard} trend={transaction.method ?? "No method recorded"} />
        <StatCard
          label="Linked invoice"
          value={transaction.invoice?.invoiceNumber ?? "None"}
          icon={FileText}
          trend={transaction.invoice ? formatLedgerMoney(transaction.invoice.amount, transaction.invoice.currency) : "Standalone entry"}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Transaction details</h2>
                <p className="mt-1 text-[12px] text-gray-500">Reconciliation context and audit metadata.</p>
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
            {transaction.description && (
              <div className="mt-4 rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Description</p>
                <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-gray-700">{transaction.description}</p>
              </div>
            )}
            {transaction.referenceNote && (
              <div className="mt-3 rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Reference note</p>
                <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-gray-700">{transaction.referenceNote}</p>
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href={`/admin/companies/${transaction.company.id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <Building2 className="h-3.5 w-3.5" /> Open company
              </Link>
              {transaction.invoice && (
                <Link
                  href={`/admin/control/ledger/invoices/${transaction.invoice.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
                >
                  <FileText className="h-3.5 w-3.5" /> View invoice
                </Link>
              )}
              <Link
                href="/admin/control/dunning"
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Collections
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <h2 className="text-[13px] font-semibold text-gray-900">Reconciliation summary</h2>
            <p className="mt-1 text-[12px] text-gray-500">How this entry affects the tenant&apos;s billing position.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Direction</p>
                <p className="mt-1 text-sm font-semibold text-gray-900">{ledgerStatusLabel(transaction.type)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Settlement</p>
                <p className="mt-1 text-sm font-semibold text-gray-900">{ledgerStatusLabel(transaction.status)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">Currency</p>
                <p className="mt-1 text-sm font-semibold text-gray-900">{transaction.currency}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-2">
          <TransactionDetailActions
            transaction={{
              id: transaction.id,
              reference: transaction.reference,
              companyId: transaction.companyId,
              invoiceId: transaction.invoiceId,
              amount: transaction.amount,
              currency: transaction.currency,
              type: transaction.type,
              status: transaction.status,
              provider: transaction.provider,
              method: transaction.method,
              happenedAt: transaction.happenedAt.toISOString(),
              description: transaction.description,
              referenceNote: transaction.referenceNote,
            }}
            invoices={companyInvoices.map((invoice) => ({
              id: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              amount: invoice.amount,
              currency: invoice.currency,
            }))}
          />
        </div>
      </div>
    </div>
  );
}
