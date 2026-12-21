import { Activity, CircleDollarSign, ReceiptText, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { BillingLedgerModule } from "@/components/admin/billing-ledger-module";
import { BillingAuditTrail } from "@/components/admin/billing-audit-trail";
import {
  formatLedgerMoney,
  invoicePaidAmount,
} from "@/lib/billing-ledger";
import { requirePlatformAdmin } from "@/lib/platform-control";

export default async function PlatformLedgerPage() {
  await requirePlatformAdmin();

  const [companies, invoices, transactions, logs] = await Promise.all([
    prisma.company.findMany({
      select: { id: true, name: true, slug: true, billingEmail: true, email: true },
      orderBy: { name: "asc" },
    }),
    prisma.invoice.findMany({
      include: {
        company: { select: { id: true, name: true, slug: true } },
        transactions: { select: { amount: true, type: true, status: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 500,
    }),
    prisma.transaction.findMany({
      include: {
        company: { select: { id: true, name: true, slug: true } },
        invoice: { select: { invoiceNumber: true } },
      },
      orderBy: { happenedAt: "desc" },
      take: 500,
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { module: "billing" },
          { module: "subscription" },
          { action: { contains: "payment", mode: "insensitive" } },
          { action: { contains: "invoice", mode: "insensitive" } },
        ],
      },
      include: { company: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const invoiceRows = invoices.map((invoice) => ({
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    companyId: invoice.companyId,
    companyName: invoice.company.name,
    companySlug: invoice.company.slug,
    amount: invoice.amount,
    currency: invoice.currency,
    status: invoice.status,
    issuedAt: invoice.issuedAt.toISOString(),
    dueAt: invoice.dueAt?.toISOString() ?? null,
    paidAt: invoice.paidAt?.toISOString() ?? null,
    reference: invoice.reference,
    description: invoice.description,
    transactionCount: invoice.transactions.length,
  }));

  const transactionRows = transactions.map((txn) => ({
    id: txn.id,
    reference: txn.reference,
    companyId: txn.companyId,
    companyName: txn.company.name,
    companySlug: txn.company.slug,
    invoiceId: txn.invoiceId,
    invoiceNumber: txn.invoice?.invoiceNumber ?? null,
    amount: txn.amount,
    currency: txn.currency,
    type: txn.type,
    status: txn.status,
    provider: txn.provider,
    method: txn.method,
    happenedAt: txn.happenedAt.toISOString(),
    description: txn.description,
  }));

  const auditRows = logs.map((log) => ({
    id: log.id,
    createdAt: log.createdAt.toISOString(),
    actorName: log.actorName,
    actorRole: log.actorRole,
    action: log.action,
    module: log.module,
    entityId: log.entityId,
    entityLabel: log.entityLabel,
    companyId: log.companyId,
    companyName: log.company?.name ?? null,
    ipAddress: log.ipAddress,
    meta:
      log.meta && typeof log.meta === "object" && !Array.isArray(log.meta)
        ? (log.meta as Record<string, unknown>)
        : null,
  }));

  const paidAmount = invoices.reduce(
    (sum, invoice) => sum + invoicePaidAmount(invoice.transactions),
    0
  );
  const totalInvoiced = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const outstanding = Math.max(0, totalInvoiced - paidAmount);
  const recordedPayments = transactions.filter((t) => t.type === "PAYMENT" && t.status === "COMPLETED").length;

  return (
    <div className="w-full space-y-5">
      <PageLiveRefresh types={["subscription_updated", "audit_updated", "dashboard_updated"]} />
      <PageHeader
        title="Invoices & transactions"
        description="Manual invoices and money movements across every tenant, with full detail pages and reconciliation actions."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Invoices" value={invoices.length} icon={ReceiptText} trend={`${formatLedgerMoney(totalInvoiced)} billed`} />
        <StatCard label="Outstanding" value={formatLedgerMoney(outstanding)} icon={CircleDollarSign} trend="Across all tenants" />
        <StatCard label="Transactions" value={transactions.length} icon={Wallet} trend={`${recordedPayments} completed payments`} />
        <StatCard label="Billing events" value={logs.length} icon={Activity} trend="Live audit activity" />
      </div>

      <BillingLedgerModule
        companies={companies}
        invoices={invoiceRows}
        transactions={transactionRows}
      />

      <BillingAuditTrail logs={auditRows} />
    </div>
  );
}
