"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  ChevronRight,
  ExternalLink,
  Loader2,
  Lock,
  Search,
  Unlock,
  X,
} from "lucide-react";
import { notify, readApiError } from "@/lib/toast";
import { SUBSCRIPTION_PLANS, getPlan, planLabel } from "@/lib/subscription-plans";

type UsageRow = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  subscriptionStatus: string;
  isLocked: boolean;
  isActive: boolean;
  users: number;
  allowance: number | null;
  percent: number;
  status: string;
};

const statusClass = (status: string) => {
  const n = status.toUpperCase();
  if (["ACTIVE"].includes(n)) return "bg-emerald-50 text-emerald-700";
  if (["OVER LIMIT", "LOCKED", "PAST_DUE", "CANCELLED", "NOT CONFIGURED"].includes(n))
    return "bg-rose-50 text-rose-700";
  if (["TRIAL", "AT LIMIT", "PENDING", "WARNING"].includes(n)) return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-600";
};

const statusLabel = (s: string) => s.replaceAll("_", " ");

export function UsageAdminTable({ rows: initialRows }: { rows: UsageRow[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState("");
  const [planFilter, setPlanFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sort, setSort] = useState<"usage_desc" | "usage_asc" | "name" | "over">("over");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState("");

  const plans = useMemo(() => [...new Set(initialRows.map((r) => r.plan))].sort(), [initialRows]);
  const statuses = useMemo(() => [...new Set(initialRows.map((r) => r.status))].sort(), [initialRows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (planFilter !== "ALL" && r.plan !== planFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q);
    });
    list = [...list].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "usage_asc") return a.percent - b.percent;
      if (sort === "over") {
        const ao = a.status === "OVER LIMIT" ? 2 : a.status === "AT LIMIT" ? 1 : 0;
        const bo = b.status === "OVER LIMIT" ? 2 : b.status === "AT LIMIT" ? 1 : 0;
        return bo - ao || b.percent - a.percent || a.name.localeCompare(b.name);
      }
      return b.percent - a.percent || b.users - a.users;
    });
    return list;
  }, [rows, query, planFilter, statusFilter, sort]);

  async function patchCompany(id: string, body: Record<string, unknown>, success: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/companies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, "Update failed"));
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as { company?: any };
      notify.success(success);
      router.refresh();
      return data.company ?? true;
    } catch {
      notify.error("Update failed");
      return null;
    } finally {
      setBusyId(null);
    }
  }

  function recompute(row: UsageRow, patch: Partial<UsageRow>): UsageRow {
    const next = { ...row, ...patch };
    const plan = getPlan(next.plan);
    const allowance = plan.maxEmployees >= 999_999 ? null : plan.maxEmployees;
    const unlimited = allowance === null;
    const percent = unlimited ? 0 : Math.round((next.users / Math.max(allowance, 1)) * 100);
    const status = unlimited
      ? next.subscriptionStatus
      : next.users > allowance
        ? "OVER LIMIT"
        : next.users === allowance
          ? "AT LIMIT"
          : next.subscriptionStatus;
    return { ...next, allowance, percent, status };
  }

  async function savePlan(row: UsageRow) {
    if (!draftPlan || draftPlan === row.plan) {
      setEditingId(null);
      return;
    }
    const ok = await patchCompany(row.id, { planId: draftPlan }, `Plan updated to ${planLabel(draftPlan)}`);
    if (ok) {
      setRows((prev) => prev.map((r) => (r.id === row.id ? recompute(r, { plan: draftPlan }) : r)));
      setEditingId(null);
    }
  }

  async function toggleLock(row: UsageRow) {
    const next = !row.isLocked;
    const ok = await patchCompany(row.id, { isLocked: next }, next ? `${row.name} locked` : `${row.name} unlocked`);
    if (ok) setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, isLocked: next } : r)));
  }

  async function markStatus(row: UsageRow, subscriptionStatus: string) {
    const ok = await patchCompany(row.id, { subscriptionStatus }, `${row.name} marked ${statusLabel(subscriptionStatus)}`);
    if (ok) setRows((prev) => prev.map((r) => (r.id === row.id ? recompute(r, { subscriptionStatus }) : r)));
  }

  const hasFilters = query || planFilter !== "ALL" || statusFilter !== "ALL" || sort !== "over";

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div>
          <h2 className="text-[13px] font-semibold text-gray-900">Plan utilisation by tenant</h2>
          <p className="mt-1 text-xs text-gray-500">
            Live user-profile counts against plan allowances. Click a tenant for full usage details and actions.
          </p>
        </div>
        <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">LIVE</span>
      </div>

      <div className="flex flex-col gap-2 border-b border-gray-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company or slug..."
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-[12.5px] placeholder:text-gray-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[12.5px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
            aria-label="Filter by plan"
          >
            <option value="ALL">All plans</option>
            {plans.map((p) => (
              <option key={p} value={p}>{planLabel(p)}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[12.5px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
            aria-label="Filter by status"
          >
            <option value="ALL">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{statusLabel(s)}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              setSort((s) =>
                s === "over" ? "usage_desc" : s === "usage_desc" ? "usage_asc" : s === "usage_asc" ? "name" : "over"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-600 hover:bg-gray-50"
            title="Change sort"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {sort === "over" ? "Needs attention" : sort === "usage_desc" ? "Usage high-low" : sort === "usage_asc" ? "Usage low-high" : "Name"}
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setQuery(""); setPlanFilter("ALL"); setStatusFilter("ALL"); setSort("over"); }}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-2 text-[12px] text-gray-500 hover:bg-gray-50"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left">
          <thead>
            <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-400">
              <th className="px-5 py-3 font-semibold">Company</th>
              <th className="px-5 py-3 font-semibold">Plan / allowance</th>
              <th className="px-5 py-3 font-semibold">Usage</th>
              <th className="px-5 py-3 font-semibold">Utilisation</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Quick actions</th>
              <th className="px-4 py-3 font-semibold"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.map((row) => {
              const busy = busyId === row.id;
              const editing = editingId === row.id;
              const unlimited = row.allowance === null;
              return (
                <tr key={row.id} className="group hover:bg-violet-50/30">
                  <td className="px-5 py-3">
                    <Link href={`/admin/control/usage/${row.id}`} className="block">
                      <p className="text-[12.5px] font-medium text-gray-900 group-hover:text-violet-700">{row.name}</p>
                      <p className="text-[11px] text-gray-500">{row.slug}</p>
                    </Link>
                  </td>
                  <td className="px-5 py-3">
                    {editing ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={draftPlan}
                          onChange={(e) => setDraftPlan(e.target.value)}
                          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[12px] text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                          disabled={busy}
                        >
                          {SUBSCRIPTION_PLANS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.maxEmployees >= 999_999 ? "(Unlimited)" : `(${p.maxEmployees})`}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => savePlan(row)}
                          disabled={busy}
                          className="rounded-lg bg-[#7B61FF] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#6c53f0] disabled:opacity-60"
                        >
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] text-gray-500 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setEditingId(row.id); setDraftPlan(row.plan); }}
                        className="text-left"
                        title="Click to adjust plan/allowance"
                      >
                        <p className="text-[12.5px] text-gray-700 underline decoration-dotted underline-offset-2 hover:text-violet-700">
                          {planLabel(row.plan)}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {unlimited ? "Unlimited allowance" : `${row.allowance?.toLocaleString("en-NG")} seats`}
                        </p>
                      </button>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-[12.5px] font-medium text-gray-900">{row.users.toLocaleString("en-NG")}</p>
                    <p className="text-[11px] text-gray-400">
                      {unlimited ? "no cap" : row.users > (row.allowance ?? 0) ? `${(row.users - (row.allowance ?? 0)).toLocaleString("en-NG")} over` : `${Math.max(0, (row.allowance ?? 0) - row.users).toLocaleString("en-NG")} free`}
                    </p>
                  </td>
                  <td className="px-5 py-3">
                    {unlimited ? (
                      <span className="text-[12px] text-gray-400">No limit</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-gray-100">
                          <div
                            className={`h-full rounded-full ${
                              row.percent >= 100 ? "bg-rose-500" : row.percent >= 80 ? "bg-amber-500" : "bg-violet-500"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, row.percent))}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-gray-500">{row.percent}%</span>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass(row.status)}`}>
                      {statusLabel(row.status)}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => { setEditingId(row.id); setDraftPlan(row.plan); }}
                        className="rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] font-medium text-gray-600 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50"
                      >
                        Adjust plan
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleLock(row)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${
                          row.isLocked
                            ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            : "border-amber-200 text-amber-700 hover:bg-amber-50"
                        }`}
                      >
                        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : row.isLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        {row.isLocked ? "Unlock" : "Lock"}
                      </button>
                      {row.status === "OVER LIMIT" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => markStatus(row, "PAST_DUE")}
                          className="rounded-lg border border-rose-200 px-2 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Mark past due
                        </button>
                      )}
                      {row.subscriptionStatus === "PAST_DUE" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => markStatus(row, "ACTIVE")}
                          className="rounded-lg border border-emerald-200 px-2 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          Mark active
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/control/usage/${row.id}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
                    >
                      Details <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center text-sm text-gray-500">
                  {rows.length === 0 ? "No tenants have been created yet." : "No tenants match your filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-gray-100 px-5 py-3 text-[11px] text-gray-400">
        Showing {filtered.length} of {rows.length} tenants. Use “Adjust plan” to increase/reduce allowance, or open Details for full controls.
      </div>
    </div>
  );
}
