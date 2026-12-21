"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowUpDown, ChevronRight, Search, X } from "lucide-react";
import { LedgerLiveStatus } from "@/components/admin/ledger-live-status";

export type BillingAuditRow = {
  id: string;
  createdAt: string;
  actorName: string;
  actorRole: string | null;
  action: string;
  module: string;
  entityId: string | null;
  entityLabel: string | null;
  companyId: string | null;
  companyName: string | null;
  ipAddress: string | null;
  meta: Record<string, unknown> | null;
};

const statusClass = (status: string) => {
  const value = status.toUpperCase();
  if (
    [
      "ACTIVE",
      "CONNECTED",
      "SENT",
      "READY",
      "PUBLISHED",
      "PAID",
      "RESOLVED",
      "COMPLETED",
      "CONFIGURED",
      "APPROVE",
      "REACTIVATE",
    ].includes(value)
  )
    return "bg-emerald-50 text-emerald-700";
  if (
    [
      "PAST_DUE",
      "ERROR",
      "FAILED",
      "LOCKED",
      "CANCELLED",
      "SUSPENDED",
      "OVER LIMIT",
      "NOT CONFIGURED",
      "REJECT",
      "DELETE",
      "SUSPEND",
    ].includes(value)
  )
    return "bg-rose-50 text-rose-700";
  if (
    [
      "TRIAL",
      "PENDING",
      "QUEUED",
      "AT LIMIT",
      "WARNING",
      "IN PROGRESS",
      "DRAFT",
      "UPDATE",
      "SETTING",
      "CREATE",
    ].includes(value)
  )
    return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-600";
};

const label = (value: string) => value.replaceAll("_", " ");

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const filterClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[12.5px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-500/25";

export function BillingAuditTrail({ logs }: { logs: BillingAuditRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  const actions = useMemo(
    () => [...new Set(logs.map((log) => log.action))].sort(),
    [logs]
  );
  const modules = useMemo(
    () => [...new Set(logs.map((log) => log.module))].sort(),
    [logs]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs
      .filter((log) => {
        if (actionFilter !== "ALL" && log.action !== actionFilter) return false;
        if (moduleFilter !== "ALL" && log.module !== moduleFilter) return false;
        if (!q) return true;
        return [
          log.actorName,
          log.actorRole ?? "",
          log.action,
          log.module,
          log.entityLabel ?? "",
          log.entityId ?? "",
          log.companyName ?? "",
          log.ipAddress ?? "",
          JSON.stringify(log.meta ?? {}),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const delta = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return sort === "newest" ? delta : -delta;
      });
  }, [logs, query, actionFilter, moduleFilter, sort]);

  const hasFilters = Boolean(query) || actionFilter !== "ALL" || moduleFilter !== "ALL" || sort !== "newest";

  return (
    <div id="billing-audit-trail" className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div>
          <h2 className="text-[13px] font-semibold text-gray-900">Billing audit trail</h2>
          <p className="mt-1 text-xs text-gray-500">
            Ledger actions and subscription changes. Click any event for its full detail page.
          </p>
        </div>
        <LedgerLiveStatus />
      </div>

      <div className="flex flex-col gap-2 border-b border-gray-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search actor, action, entity, metadata..."
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-[12.5px] placeholder:text-gray-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            className={filterClass}
            aria-label="Filter audit events by action"
          >
            <option value="ALL">All actions</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {label(action)}
              </option>
            ))}
          </select>
          <select
            value={moduleFilter}
            onChange={(event) => setModuleFilter(event.target.value)}
            className={filterClass}
            aria-label="Filter audit events by module"
          >
            <option value="ALL">All modules</option>
            {modules.map((module) => (
              <option key={module} value={module}>
                {module}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSort((value) => (value === "newest" ? "oldest" : "newest"))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-600 hover:bg-gray-50"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {sort === "newest" ? "Newest" : "Oldest"}
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActionFilter("ALL");
                setModuleFilter("ALL");
                setSort("newest");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-500 hover:bg-gray-50"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left">
          <thead>
            <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-400">
              <th className="px-5 py-3 font-semibold">When</th>
              <th className="px-5 py-3 font-semibold">Actor</th>
              <th className="px-5 py-3 font-semibold">Action</th>
              <th className="px-5 py-3 font-semibold">Module</th>
              <th className="px-5 py-3 font-semibold">Company</th>
              <th className="px-5 py-3 font-semibold">Entity</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {visible.map((log) => {
              const href = `/admin/control/ledger/audit/${log.id}`;
              return (
                <tr
                  key={log.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`Open details for ${label(log.action)} event on ${log.entityLabel ?? log.companyName ?? "platform"}`}
                  onClick={() => router.push(href)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(href);
                    }
                  }}
                  className="group cursor-pointer hover:bg-violet-50/30 focus:bg-violet-50/30 focus:outline-none"
                >
                  <td className="whitespace-nowrap px-5 py-3 text-[12px] text-gray-500">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-[12.5px] font-medium text-gray-900">{log.actorName}</p>
                    <p className="text-[11px] text-gray-500">{log.actorRole ?? "PLATFORM"}</p>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass(log.action)}`}>
                      {label(log.action)}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-[12.5px] text-gray-700">{label(log.module)}</td>
                  <td className="px-5 py-3 text-[12.5px] text-gray-600">
                    {log.companyName ?? <span className="text-gray-400">Platform</span>}
                  </td>
                  <td className="max-w-[240px] truncate px-5 py-3 text-[12px] text-gray-500">
                    {log.entityLabel ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={href}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
                    >
                      Details <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center text-sm text-gray-500">
                  {logs.length === 0
                    ? "No subscription or billing events are present yet."
                    : "No billing events match your filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-gray-100 px-5 py-3 text-[11px] text-gray-400">
        Showing {visible.length} of {logs.length} events. Events refresh automatically as they happen.
      </div>
    </div>
  );
}
