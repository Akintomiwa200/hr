import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Building2,
  Clock3,
  ExternalLink,
  FileText,
  Globe2,
  Hash,
  ReceiptText,
  ShieldCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { displayConnectionIp } from "@/lib/ip-display";
import { localServerAddressesForConnection } from "@/lib/local-network-addresses";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { AuditDetailActions } from "@/components/admin/audit-detail-actions";
import { LedgerLiveStatus } from "@/components/admin/ledger-live-status";
import { formatLedgerMoney } from "@/lib/billing-ledger";
import {
  formatPlatformDateTime,
  platformStatusClass,
  platformStatusLabel,
  requirePlatformAdmin,
} from "@/lib/platform-control";

function formatMetaValue(value: unknown) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export default async function BillingAuditDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const log = await prisma.auditLog.findUnique({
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
    },
  });
  if (!log) notFound();

  const meta =
    log.meta && typeof log.meta === "object" && !Array.isArray(log.meta)
      ? (log.meta as Record<string, unknown>)
      : {};

  const ids = new Set<string>();
  if (log.entityId) ids.add(log.entityId);
  for (const value of Object.values(meta)) {
    if (typeof value === "string" && value.length >= 10) ids.add(value);
  }
  const candidateIds = [...ids].slice(0, 12);

  const [invoice, transaction, relatedEvents] = await Promise.all([
    prisma.invoice.findFirst({
      where: { id: { in: candidateIds } },
      select: { id: true, invoiceNumber: true, amount: true, currency: true, status: true },
    }),
    prisma.transaction.findFirst({
      where: { id: { in: candidateIds } },
      select: { id: true, reference: true, amount: true, currency: true, type: true, status: true },
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          log.entityId ? { entityId: log.entityId } : { id: "__none__" },
          log.companyId ? { companyId: log.companyId } : { id: "__none__" },
        ],
      },
      include: { company: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const links: Array<{ label: string; href: string }> = [];
  if (invoice) links.push({ label: "Open invoice", href: `/admin/control/ledger/invoices/${invoice.id}` });
  if (transaction) links.push({ label: "Open transaction", href: `/admin/control/ledger/transactions/${transaction.id}` });
  if (log.company) links.push({ label: "Company billing", href: `/admin/companies/${log.company.id}/billing` });

  const eventJson = JSON.stringify(
    {
      id: log.id,
      createdAt: log.createdAt.toISOString(),
      actor: { name: log.actorName, role: log.actorRole, userId: log.actorUserId },
      action: log.action,
      module: log.module,
      companyId: log.companyId,
      company: log.company?.name ?? null,
      entityId: log.entityId,
      entityLabel: log.entityLabel,
      ipAddress: log.ipAddress,
      meta,
    },
    null,
    2
  );

  const details = [
    { label: "Event ID", value: log.id },
    { label: "Action", value: platformStatusLabel(log.action) },
    { label: "Module", value: platformStatusLabel(log.module) },
    { label: "Entity label", value: log.entityLabel ?? "—" },
    { label: "Entity ID", value: log.entityId ?? "—" },
    { label: "Actor", value: log.actorName },
    { label: "Actor role", value: log.actorRole ?? "PLATFORM" },
    { label: "Actor user ID", value: log.actorUserId ?? "—" },
    { label: "Company", value: log.company?.name ?? "Platform" },
    { label: "IP address", value: displayConnectionIp(log.ipAddress) },
    {
      label: "Platform context",
      value: meta.platformAdminContext ? "Yes" : "No",
    },
    { label: "Recorded", value: formatPlatformDateTime(log.createdAt) },
  ];

  return (
    <div className="w-full space-y-5">
      <PageLiveRefresh types={["audit_updated", "subscription_updated", "dashboard_updated"]} />

      <Link
        href="/admin/control/ledger#billing-audit-trail"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-gray-500 hover:text-[#7B61FF]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to billing audit trail
      </Link>

      <PageHeader
        title={`${platformStatusLabel(log.action)} · ${log.entityLabel ?? "Billing event"}`}
        description={`${platformStatusLabel(log.module)} event recorded ${formatPlatformDateTime(log.createdAt)}`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${platformStatusClass(log.action)}`}>
              {platformStatusLabel(log.action)}
            </span>
            <LedgerLiveStatus />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Action"
          value={platformStatusLabel(log.action)}
          icon={Activity}
          trend={platformStatusLabel(log.module)}
        />
        <StatCard
          label="Entity"
          value={log.entityLabel ?? "—"}
          icon={FileText}
          trend={log.entityId ? "Linked record available" : "No linked record ID"}
        />
        <StatCard
          label="Company"
          value={log.company?.name ?? "Platform"}
          icon={Building2}
          trend={log.company?.slug ?? "Platform-wide"}
        />
        <StatCard
          label="Recorded"
          value={formatPlatformDateTime(log.createdAt)}
          icon={Clock3}
          trend={displayConnectionIp(log.ipAddress, "No IP recorded")}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Event details</h2>
                <p className="mt-1 text-[12px] text-gray-500">Who performed this billing action and what it touched.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" /> Immutable
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {details.map((detail) => (
                <div key={detail.label} className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-wide text-gray-400">{detail.label}</dt>
                  <dd className="mt-0.5 break-words font-mono text-[11.5px] font-medium text-gray-800">
                    {detail.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Metadata payload</h2>
                <p className="mt-1 text-[12px] text-gray-500">Context captured at the moment of the event.</p>
              </div>
              <Hash className="h-4 w-4 text-gray-300" />
            </div>
            {Object.keys(meta).length === 0 ? (
              <p className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-[12px] text-gray-500">
                No metadata was recorded for this event.
              </p>
            ) : (
              <dl className="mt-4 divide-y divide-gray-50 overflow-hidden rounded-xl border border-gray-100">
                {Object.entries(meta).map(([key, value]) => (
                  <div key={key} className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-[180px_1fr] sm:gap-4">
                    <dt className="text-[11px] uppercase tracking-wide text-gray-400">{key}</dt>
                    <dd className="break-words font-mono text-[11.5px] text-gray-800">{formatMetaValue(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {(invoice || transaction || log.company) && (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <h2 className="text-[13px] font-semibold text-gray-900">Related records</h2>
              <p className="mt-1 text-[12px] text-gray-500">Jump to the ledger records tied to this event.</p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {invoice && (
                  <Link
                    href={`/admin/control/ledger/invoices/${invoice.id}`}
                    className="rounded-xl border border-gray-200 p-4 transition hover:border-violet-200 hover:bg-violet-50/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                        <ReceiptText className="h-3.5 w-3.5" /> Invoice
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-gray-300" />
                    </div>
                    <p className="mt-2 font-mono text-[12.5px] font-semibold text-gray-900">{invoice.invoiceNumber}</p>
                    <p className="mt-1 text-[11.5px] text-gray-500">
                      {formatLedgerMoney(invoice.amount, invoice.currency)} · {platformStatusLabel(invoice.status)}
                    </p>
                  </Link>
                )}
                {transaction && (
                  <Link
                    href={`/admin/control/ledger/transactions/${transaction.id}`}
                    className="rounded-xl border border-gray-200 p-4 transition hover:border-violet-200 hover:bg-violet-50/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                        <Wallet className="h-3.5 w-3.5" /> Transaction
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-gray-300" />
                    </div>
                    <p className="mt-2 font-mono text-[12.5px] font-semibold text-gray-900">{transaction.reference}</p>
                    <p className="mt-1 text-[11.5px] text-gray-500">
                      {formatLedgerMoney(transaction.amount, transaction.currency)} · {platformStatusLabel(transaction.type)}
                    </p>
                  </Link>
                )}
                {log.company && (
                  <Link
                    href={`/admin/companies/${log.company.id}/billing`}
                    className="rounded-xl border border-gray-200 p-4 transition hover:border-violet-200 hover:bg-violet-50/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                        <Building2 className="h-3.5 w-3.5" /> Tenant billing
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-gray-300" />
                    </div>
                    <p className="mt-2 text-[12.5px] font-semibold text-gray-900">{log.company.name}</p>
                    <p className="mt-1 text-[11.5px] text-gray-500">
                      {log.company.plan} · {platformStatusLabel(log.company.subscriptionStatus)}
                    </p>
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Related activity</h2>
                <p className="mt-1 text-[12px] text-gray-500">Nearby events for the same entity or tenant.</p>
              </div>
              <LedgerLiveStatus compact />
            </div>
            <div className="mt-4 overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full min-w-[620px] text-left">
                <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">When</th>
                    <th className="px-3 py-2 font-semibold">Action</th>
                    <th className="px-3 py-2 font-semibold">Entity</th>
                    <th className="px-3 py-2 font-semibold">Company</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {relatedEvents.map((event) => (
                    <tr
                      key={event.id}
                      className={event.id === log.id ? "bg-violet-50/40" : "hover:bg-gray-50/60"}
                    >
                      <td className="whitespace-nowrap px-3 py-2 text-[11px] text-gray-500">
                        {formatPlatformDateTime(event.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${platformStatusClass(event.action)}`}>
                          {platformStatusLabel(event.action)}
                        </span>
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-2 text-[11.5px] text-gray-700">
                        {event.entityLabel ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-[11.5px] text-gray-600">
                        {event.company?.name ?? "Platform"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Link
                          href={`/admin/control/ledger/audit/${event.id}`}
                          className="text-[11px] font-semibold text-violet-700 hover:underline"
                        >
                          {event.id === log.id ? "Current" : "Details"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {relatedEvents.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-[12px] text-gray-500">
                        No related events found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-2">
          <AuditDetailActions eventId={log.id} eventJson={eventJson} links={links} />

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center gap-2">
              <UserRound className="h-4 w-4 text-violet-600" />
              <h2 className="text-[13px] font-semibold text-gray-900">Actor snapshot</h2>
            </div>
            <dl className="mt-3 space-y-2.5">
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-gray-400">Name</dt>
                <dd className="mt-0.5 text-[12.5px] font-medium text-gray-800">{log.actorName}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-gray-400">Role</dt>
                <dd className="mt-0.5 text-[12.5px] font-medium text-gray-800">{log.actorRole ?? "PLATFORM"}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-gray-400">User ID</dt>
                <dd className="mt-0.5 break-words font-mono text-[11px] text-gray-700">{log.actorUserId ?? "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-violet-600" />
              <h2 className="text-[13px] font-semibold text-gray-900">Source</h2>
            </div>
            <p className="mt-3 font-mono text-[11.5px] break-words text-gray-700">
              {displayConnectionIp(log.ipAddress, "No IP address recorded")}
            </p>
            {localServerAddressesForConnection(log.ipAddress).map(({ name, address }) => (
              <p key={`${name}-${address}`} className="mt-2 text-[11.5px] text-gray-600">
                Current server network address ({name}) · <span className="font-mono">{address}</span>
              </p>
            ))}
            <p className="mt-2 text-[11.5px] text-gray-500">
              Recorded {formatPlatformDateTime(log.createdAt)}. This page refreshes automatically when new ledger events arrive.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
