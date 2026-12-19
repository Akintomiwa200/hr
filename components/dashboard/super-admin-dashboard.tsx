"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  Filter,
  LayoutGrid,
  LifeBuoy,
  List,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { CompanyRowMenu } from "@/components/admin/company-row-menu";
import { DashboardLiveRefresh } from "./dashboard-live-refresh";
import { DepartmentSplitChart } from "./department-split-chart";
import { cn } from "@/lib/utils";

type SuperAdminData = Awaited<
  ReturnType<typeof import("@/lib/dashboard-data").getSuperAdminDashboardData>
>;

function greetingForHour(hour: number) {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function formatHeaderDate(date: Date) {
  const day = date.getDate();
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return { day, label: `${weekday}, ${month}` };
}

function HeatCell({ intensity, title }: { intensity: number; title?: string }) {
  const tone =
    intensity >= 80
      ? "bg-[#6d28d9]"
      : intensity >= 55
        ? "bg-[#8b5cf6]"
        : intensity >= 30
          ? "bg-[#c4b5fd]"
          : intensity > 0
            ? "bg-[#ede9fe]"
            : "bg-[#f3f4f6]";
  return <span className={cn("h-2.5 rounded-sm", tone)} title={title} />;
}

function Donut({ percent, label = "Response" }: { percent: number; label?: string }) {
  const r = 36;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  return (
    <div className="relative h-[108px] w-[108px]">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#ede9fe" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#acceptGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
        <defs>
          <linearGradient id="acceptGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[22px] font-bold leading-none text-gray-900">{percent}%</span>
        <span className="mt-1 text-[10px] font-medium text-gray-500">{label}</span>
      </div>
    </div>
  );
}

function EnergyBar({
  label,
  value,
  variant,
}: {
  label: string;
  value: number;
  variant: "energetic" | "balanced" | "muted";
}) {
  const pattern =
    variant === "energetic"
      ? "repeating-linear-gradient(90deg,#6d28d9 0 6px,#7c3aed 6px 10px)"
      : variant === "balanced"
        ? "repeating-linear-gradient(90deg,#8b5cf6 0 5px,#a78bfa 5px 9px)"
        : "repeating-linear-gradient(90deg,#c4b5fd 0 4px,#ddd6fe 4px 8px)";
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-gray-900">{label}</span>
        <span className="text-[12px] font-medium text-gray-500">{value}%</span>
      </div>
      <div className="h-3.5 overflow-hidden rounded-full bg-violet-50">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${value <= 0 ? 0 : Math.min(100, Math.max(4, value))}%`,
            backgroundImage: pattern,
          }}
        />
      </div>
    </div>
  );
}

export function SuperAdminDashboard({
  data,
  userName,
}: {
  userName: string;
  data: SuperAdminData;
}) {
  const now = useMemo(() => new Date(), []);
  const { day, label } = formatHeaderDate(now);
  const greeting = greetingForHour(now.getHours());
  const [pipelineView, setPipelineView] = useState<"board" | "list">("board");
  const [requestFilter, setRequestFilter] = useState("");

  const nextRenewalLabel = new Date(data.billing.nextRenewal).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const filteredRequests = data.priorityRequests.filter((item) => {
    const q = requestFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q)
    );
  });

  const growthPositive = data.userGrowth >= 0;
  const activityPositive = data.platformActivity.trend >= 0;

  return (
    <div className="w-full space-y-5 bg-[#F8F9FB] -mx-1 px-1 sm:px-0">
      <DashboardLiveRefresh />

      {/* Header */}
      <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-3">
          <div className="leading-none">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">
              Today
            </p>
            <p className="mt-1 text-[28px] font-bold tracking-tight text-gray-900 sm:text-[32px]">
              {day}
            </p>
          </div>
          <p className="pt-6 text-[15px] font-medium text-gray-500">{label}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/companies"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#8B5CF6] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(124,58,237,0.7)] transition hover:brightness-105"
          >
            New Entry <Plus className="h-4 w-4" strokeWidth={2.5} />
          </Link>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API download */}
          <a
            href="/api/dashboard/export?type=dashboard"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#1E1B4B] px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#312e81]"
          >
            <Download className="h-4 w-4" />
            Download Report
          </a>
        </div>

        <div className="xl:text-right">
          <h1 className="text-[26px] font-bold tracking-tight text-gray-900 sm:text-[30px]">
            {greeting}, <span className="text-[#7C3AED]">{userName}</span>
          </h1>
          <p className="mt-1 text-[13px] text-gray-500">
            You have{" "}
            <span className="font-semibold text-gray-800">{data.pendingRequests}</span> pending
            requests today.
          </p>
        </div>
      </header>

      {/* Top row */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        {/* Billing */}
        <div className="relative overflow-hidden rounded-[22px] bg-[#14131F] p-5 text-white shadow-[0_16px_40px_-20px_rgba(20,19,31,0.65)] xl:col-span-3 min-h-[210px] flex flex-col">
          <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-violet-500/20 blur-2xl" />
          <span className="relative inline-flex w-fit rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-violet-200 ring-1 ring-white/10">
            Billing
          </span>
          <p className="relative mt-5 text-[15px] font-medium text-white/90">
            Next Renewal:{" "}
            <span className="font-semibold text-white">{nextRenewalLabel}</span>
          </p>
          <div className="relative mt-5">
            <div className="mb-2 flex items-center justify-between text-[11px] text-white/60">
              <span>{data.billing.cycleComplete}% Cycle Complete</span>
              {data.billing.pastDueCount > 0 && (
                <span className="text-rose-300">{data.billing.pastDueCount} past due</span>
              )}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA]"
                style={{ width: `${data.billing.cycleComplete}%` }}
              />
            </div>
          </div>
          <Link
            href="/admin/billing"
            className="relative mt-auto inline-flex w-full items-center justify-center rounded-2xl bg-white py-3 text-[13px] font-semibold text-gray-900 transition hover:bg-violet-50"
          >
            Manage Billing
          </Link>
        </div>

        {/* Platform Users */}
        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] xl:col-span-2 min-h-[210px] flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[42px] font-bold leading-none tracking-tight text-gray-900">
              {data.totalUsers}
            </p>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                growthPositive ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
              )}
            >
              {growthPositive ? "+" : ""}
              {data.userGrowth}%
            </span>
          </div>
          <p className="mt-2 text-[13px] font-medium text-gray-500">Platform Users</p>
          <div className="mt-auto flex items-center pt-6">
            <div className="flex -space-x-2">
              {data.recentUsers.slice(0, 3).map((usr) =>
                usr.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={usr.id}
                    src={usr.avatar}
                    alt={usr.name}
                    className="h-8 w-8 rounded-full border-2 border-white object-cover"
                  />
                ) : (
                  <span
                    key={usr.id}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-violet-100 text-[10px] font-bold text-violet-700"
                    title={usr.name}
                  >
                    {usr.label}
                  </span>
                )
              )}
            </div>
            {data.activeCompanies > 0 && (
              <span
                className="ml-2 text-[12px] font-semibold text-gray-500"
                title="Active tenants"
              >
                +{data.activeCompanies}
              </span>
            )}
          </div>
        </div>

        {/* Platform Control + Open Tickets stack */}
        <div className="flex flex-col gap-4 xl:col-span-2">
          <div className="flex flex-1 flex-col justify-between rounded-[22px] bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] p-5 text-white shadow-[0_14px_32px_-16px_rgba(124,58,237,0.55)] min-h-[96px]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[14px] font-semibold leading-snug">
                  <ShieldCheck className="h-3.5 w-3.5 opacity-80" />
                  Platform Control
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    data.platformLive ? "bg-emerald-300" : "bg-amber-300"
                  )}
                />
                {data.platformLive ? "Live" : "Idle"}
              </span>
            </div>
          </div>
          <div className="flex flex-1 items-center gap-3 rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] min-h-[96px]">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
              <LifeBuoy className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[22px] font-bold leading-none text-gray-900">
                {data.openSupportTickets}
              </p>
              <p className="mt-1 text-[13px] font-medium text-gray-500">Open Tickets</p>
            </div>
          </div>
        </div>

        {/* Active Tenants & Platform Activity */}
        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] xl:col-span-5 min-h-[210px] flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-[34px] font-bold leading-none tracking-tight text-gray-900">
                  {data.platformActivity.rate.toFixed(1)}%
                </p>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    activityPositive
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-rose-50 text-rose-600"
                  )}
                  title="Week-over-week platform audit event change"
                >
                  {activityPositive ? "+" : ""}
                  {data.platformActivity.trend}%
                </span>
              </div>
              <p className="mt-2 text-[13px] font-medium text-gray-500">Active Tenants</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1.5">
            {data.platformActivity.heatmap.map((cell) => (
              <HeatCell
                key={cell.date}
                intensity={cell.intensity}
                title={`${cell.label} · ${cell.count} ${cell.count === 1 ? "event" : "events"}`}
              />
            ))}
          </div>
          <p className="mt-auto pt-4 text-[12px] text-gray-400">
            {data.platformActivity.summary}
          </p>
        </div>
      </section>

      {/* Middle row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[34px] font-bold leading-none tracking-tight text-gray-900">
              {data.pendingDemoRequests}
            </p>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#7C3AED]">
              Pending
            </span>
          </div>
          <p className="mt-2 text-[13px] font-medium text-gray-500">Demo Requests</p>
        </div>

        <div className="flex items-center justify-center rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)]">
          <Donut percent={data.responseRate} label="Response" />
        </div>

        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)]">
          <p className="text-[13px] font-semibold text-gray-900">Tenant Growth</p>
          <div className="mt-4 flex h-[88px] items-end justify-between gap-2 px-1">
            {data.tenantGrowthBars.map((bar) => (
              <div key={bar.label} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-[72px] w-full items-end justify-center">
                  <div
                    className="w-full max-w-[28px] rounded-t-lg bg-gradient-to-t from-[#6D28D9] to-[#C4B5FD]"
                    style={{ height: `${Math.max(12, bar.height)}%` }}
                    title={`${bar.value} ${bar.value === 1 ? "tenant" : "tenants"}`}
                  />
                </div>
                <span className="text-[10px] font-medium text-gray-400">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom row */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Department split */}
        <div className="flex flex-col rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] xl:col-span-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-bold text-gray-900">Department Split</p>
              <p className="mt-1 text-[12px] text-gray-500">Workforce distribution by team.</p>
            </div>
            {data.departmentSplit.length > 0 && (
              <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#7C3AED]">
                {data.departmentSplit.length}{" "}
                {data.departmentSplit.length === 1 ? "team" : "teams"}
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-1 flex-col">
            <DepartmentSplitChart items={data.departmentSplit} />
          </div>
        </div>

        {/* Request Pipeline */}
        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] xl:col-span-6 flex flex-col">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[15px] font-bold text-gray-900">Request Pipeline</p>
              <p className="mt-1 text-[12px] text-gray-500">
                Manage pending demos &amp; support tickets.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setPipelineView("board")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition",
                  pipelineView === "board"
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Board
              </button>
              <button
                type="button"
                onClick={() => setPipelineView("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition",
                  pipelineView === "list"
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                )}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={requestFilter}
                onChange={(e) => setRequestFilter(e.target.value)}
                placeholder="Filter requests."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-[13px] text-gray-800 outline-none ring-[#7C3AED]/30 placeholder:text-gray-400 focus:bg-white focus:ring-2"
              />
            </div>
            <button
              type="button"
              onClick={() => setRequestFilter("")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2.5 text-[12px] font-semibold text-gray-600 hover:bg-gray-50"
            >
              <Filter className="h-3.5 w-3.5" />
              Filter
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-gray-600">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Demos · {data.pendingDemoRequests}
            </span>
            <span className="inline-flex items-center gap-1.5 text-gray-600">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              Tickets · {data.openSupportTickets}
            </span>
            <span className="ml-auto inline-flex items-center gap-2 text-[13px] font-semibold text-gray-900">
              {data.avgResponseLabel} Avg response
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">
                live
              </span>
            </span>
          </div>

          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
              Top Priorities
            </p>
            <div
              className={cn(
                "mt-3 gap-2",
                pipelineView === "board" ? "grid sm:grid-cols-2" : "flex flex-col"
              )}
            >
              {filteredRequests.length > 0 ? (
                filteredRequests.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="rounded-xl border border-gray-100 bg-gray-50/80 px-3.5 py-3 transition hover:border-violet-200 hover:bg-violet-50/40"
                  >
                    <p className="truncate text-[13px] font-semibold text-gray-900">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">{item.meta}</p>
                  </Link>
                ))
              ) : (
                <p className="text-[13px] text-gray-400 py-2">
                  No open requests match this filter.
                </p>
              )}
            </div>
          </div>

          <div className="mt-auto pt-5">
            <div className="flex flex-col gap-3 rounded-2xl bg-[#14131F] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[14px] font-semibold text-white">Review Requests</p>
                <p className="mt-0.5 text-[12px] text-white/55">
                  {data.pendingRequests} open across platform
                </p>
              </div>
              <Link
                href="/admin/control/demo-requests"
                className="inline-flex items-center justify-center rounded-xl bg-[#7C3AED] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#6D28D9]"
              >
                Start Review
              </Link>
            </div>
          </div>
        </div>

        {/* Tenant status */}
        <div className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)] xl:col-span-3">
          <p className="text-[15px] font-bold text-gray-900">Tenant Status</p>
          <p className="mt-1 text-[12px] text-gray-500">Subscription health mix.</p>
          <div className="mt-6 space-y-5">
            <EnergyBar label="Active" value={data.tenantStatus.active} variant="energetic" />
            <EnergyBar label="Trial" value={data.tenantStatus.trial} variant="balanced" />
            <EnergyBar label="At Risk" value={data.tenantStatus.atRisk} variant="muted" />
          </div>
        </div>
      </section>

      {/* Companies strip — platform admin essentials retained */}
      <section className="rounded-[22px] border border-gray-100/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-18px_rgba(16,24,40,0.14)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-bold text-gray-900">Companies</p>
            <p className="mt-0.5 text-[12px] text-gray-500">
              {data.activeCompanies} active · {data.totalUsers} platform users
            </p>
          </div>
          <Link
            href="/admin/companies"
            className="text-[12px] font-semibold text-[#7C3AED] hover:underline"
          >
            Manage
          </Link>
        </div>
        <div className="-mx-1 overflow-x-auto">
          {data.companies.length > 0 ? (
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                  <th className="px-3 pb-2 font-semibold">Company</th>
                  <th className="px-3 pb-2 font-semibold">Plan</th>
                  <th className="px-3 pb-2 font-semibold">Users</th>
                  <th className="px-3 pb-2 font-semibold">Status</th>
                  <th className="w-10 px-1 pb-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.companies.map((company) => (
                  <tr
                    key={company.id}
                    className="rounded-lg transition-colors hover:bg-violet-50/40"
                  >
                    <td className="px-3 py-3">
                      <p className="truncate text-[13px] font-semibold text-gray-900">
                        {company.name}
                      </p>
                      <p className="text-[11px] text-gray-400">{company.slug}</p>
                    </td>
                    <td className="px-3 py-3 text-[12px] capitalize text-gray-600">
                      {company.plan}
                    </td>
                    <td className="px-3 py-3 text-[12px] text-gray-600">
                      {company._count.users}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          company.isLocked
                            ? "bg-rose-50 text-rose-700"
                            : company.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-gray-100 text-gray-500"
                        )}
                      >
                        {company.isLocked
                          ? "Locked"
                          : company.isActive
                            ? "Active"
                            : "Inactive"}
                      </span>
                    </td>
                    <td className="px-1 py-3">
                      <CompanyRowMenu company={company} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-gray-400">No companies registered yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
