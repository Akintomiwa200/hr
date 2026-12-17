import Link from "next/link";
import {
  Building2,
  Database,
  FileText,
  HardDrive,
  HardDriveDownload,
  Layers3,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { DatabaseLiveRefresh } from "@/components/admin/database-live-refresh";
import { planLabel } from "@/lib/subscription-plans";
import {
  formatPlatformDate,
  platformStatusClass,
  platformStatusLabel,
  requirePlatformAdmin,
} from "@/lib/platform-control";

const STORAGE_COLORS = ["bg-violet-600", "bg-sky-500", "bg-amber-500", "bg-emerald-500", "bg-rose-500", "bg-gray-400"];

function tableCategory(tableName: string) {
  const name = tableName.toLowerCase();
  if (/document|folder|upload|attachment|file|archive/.test(name)) return "Documents & files";
  if (/employee|user|company|department|branch|role|permission|staff|team/.test(name)) return "People & access";
  if (/attendance|leave|shift|payroll|salary|loan|bonus|resign|time|holiday/.test(name)) return "Time & payroll";
  if (/job|candidate|application|interview|recruit|offer/.test(name)) return "Hiring";
  if (/training|learning|course|lesson|performance|appraisal|review|kpi|checklist/.test(name)) return "Learning & performance";
  return "Other platform data";
}

function formatStorage(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit += 1;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unit]}`;
}

export default async function PlatformDatabasePage() {
  await requirePlatformAdmin();

  const [companies, employeeCount, documentCount] = await Promise.all([
    prisma.company.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.employee.count(),
    prisma.document.count(),
  ]);

  let storageUsedBytes: number | null = null;
  let storageCategories: { name: string; bytes: number }[] = [];
  let storageError = false;
  try {
    const [databaseRows, tableRows] = await Promise.all([
      prisma.$queryRaw<Array<{ bytes: string }>>`SELECT pg_database_size(current_database())::text AS bytes`,
      prisma.$queryRaw<Array<{ tableName: string; bytes: string }>>`
        SELECT c.relname::text AS "tableName",
               pg_total_relation_size(c.oid)::text AS bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'm')
      `,
    ]);
    storageUsedBytes = Number(databaseRows[0]?.bytes ?? 0);
    const grouped = new Map<string, number>();
    for (const row of tableRows) {
      const category = tableCategory(row.tableName);
      grouped.set(category, (grouped.get(category) ?? 0) + Number(row.bytes));
    }
    storageCategories = [...grouped.entries()]
      .map(([name, bytes]) => ({ name, bytes }))
      .sort((a, b) => b.bytes - a.bytes);
  } catch {
    storageError = true;
  }

  const totalUsers = companies.reduce((sum, company) => sum + company._count.users, 0);
  const provider = process.env.DATABASE_URL?.startsWith("postgres")
    ? "PostgreSQL"
    : "configured Prisma database";

  return (
    <div className="w-full space-y-6">
      <DatabaseLiveRefresh />
      <PageHeader
        title="Database & tenant capacity"
        description="See how customer accounts and records are distributed across the platform database."
      />

      <section aria-label="Database totals" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Tenants", value: companies.length, detail: "Company accounts", icon: Building2, tint: "bg-violet-50 text-violet-700" },
          { label: "User profiles", value: totalUsers, detail: "Profiles across tenants", icon: Users, tint: "bg-sky-50 text-sky-700" },
          { label: "Employee records", value: employeeCount, detail: "People records platform-wide", icon: HardDrive, tint: "bg-amber-50 text-amber-700" },
          { label: "Stored documents", value: documentCount, detail: "Document records platform-wide", icon: FileText, tint: "bg-emerald-50 text-emerald-700" },
        ].map((item) => {
          const Icon = item.icon;
          return <article key={item.label} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-gray-500">{item.label}</p><p className="mt-2 text-3xl font-semibold tracking-tight text-gray-950">{item.value.toLocaleString()}</p></div><div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tint}`}><Icon className="h-5 w-5" /></div></div>
            <p className="mt-3 text-xs text-gray-500">{item.detail}</p>
          </article>;
        })}
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 px-5 py-5 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700"><Database className="h-5 w-5" /></div>
            <div><h2 className="text-sm font-semibold text-gray-900">One shared database</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-gray-500">All tenant records currently live in the same {provider}. Each company has its own account data inside that shared platform.</p></div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> CONNECTION OK</span>
        </div>
        <div className="grid gap-6 bg-gray-50/70 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(250px,0.75fr)]">
          <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4"><div><p className="text-xs font-semibold text-gray-800">User profile distribution</p><p className="mt-1 text-[11px] text-gray-500">Each segment shows a tenant’s share of company user profiles.</p></div><span className="whitespace-nowrap text-xs font-medium text-gray-600">{totalUsers.toLocaleString()} total</span></div>
            <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`User profile distribution across ${companies.length} tenants`}>
              {companies.map((company, index) => {
                const share = totalUsers ? (company._count.users / totalUsers) * 100 : 0;
                return <div key={company.id} title={`${company.name}: ${company._count.users} profiles`} style={{ width: `${share}%`, minWidth: company._count.users > 0 ? "4px" : undefined }} className={index % 2 === 0 ? "bg-violet-600" : "bg-sky-500"} />;
              })}
            </div>
            <div className="mt-5 space-y-4">
              {companies.map((company, index) => {
                const share = totalUsers ? (company._count.users / totalUsers) * 100 : 0;
                return <div key={company.id}>
                  <div className="flex items-center justify-between gap-3 text-xs"><div className="flex min-w-0 items-center gap-2"><span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${index % 2 === 0 ? "bg-violet-600" : "bg-sky-500"}`} /><span className="truncate font-medium text-gray-800">{company.name}</span></div><span className="shrink-0 text-gray-600"><strong className="font-semibold text-gray-900">{company._count.users}</strong> profiles · {share.toFixed(share % 1 === 0 ? 0 : 1)}%</span></div>
                  <div className="ml-[18px] mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className={`h-full rounded-full ${index % 2 === 0 ? "bg-violet-600" : "bg-sky-500"}`} style={{ width: `${share}%` }} /></div>
                </div>;
              })}
              {companies.length === 0 && <p className="text-xs text-gray-500">No tenant accounts are available to chart.</p>}
            </div>
          </div>
          <aside className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-amber-900"><Layers3 className="h-4 w-4" /><h3 className="text-xs font-semibold">What capacity means here</h3></div>
            <p className="mt-3 text-xs leading-5 text-amber-950/80">The counts above describe records managed by this app. They do not measure database disk space, connection limits, query load, or provider capacity.</p>
            <div className="mt-4 space-y-2 border-t border-amber-200 pt-3 text-[11px] text-amber-950/80">
              <p><span className="font-semibold">Available here:</span> tenants, profiles, employee records and document records.</p>
              <p><span className="font-semibold">Not exposed here:</span> per-tenant partitions and database-provider capacity metrics.</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 px-5 py-5 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><HardDriveDownload className="h-5 w-5" /></div>
            <div><h2 className="text-sm font-semibold text-gray-900">Database storage</h2><p className="mt-1 text-xs leading-5 text-gray-500">Live PostgreSQL database size and the share held by each group of app tables.</p></div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1.5 text-[11px] font-semibold text-gray-600"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" /> LIVE · 30 SEC</span>
        </div>
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(220px,0.65fr)_minmax(0,1.35fr)]">
          <div className="rounded-xl bg-gray-50 p-5">
            <p className="text-xs font-medium text-gray-500">Current database size</p>
            {storageUsedBytes === null ? <p className="mt-3 text-2xl font-semibold text-gray-900">Unavailable</p> : <p className="mt-2 text-3xl font-semibold tracking-tight text-gray-950">{formatStorage(storageUsedBytes)}</p>}
            <p className="mt-2 text-xs leading-5 text-gray-500">Measured directly from PostgreSQL. This is the full database size, including indexes and internal overhead.</p>
            <div className="mt-5 border-t border-gray-200 pt-4">
              <p className="text-[11px] font-semibold text-gray-700">Storage remaining</p>
              <p className="mt-1 text-xs leading-5 text-gray-500">{storageUsedBytes === null ? "Could not read the database size from this connection." : "The provider’s storage limit is not available to the app, so remaining quota cannot be calculated here."}</p>
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-xs font-semibold text-gray-800">Storage by data category</h3><p className="mt-1 text-[11px] text-gray-500">Table, index and related storage grouped by app table.</p></div><span className="text-[10px] text-gray-400">Refreshes with this page</span></div>
            {storageError ? <div className="mt-5 rounded-lg bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-900">PostgreSQL storage details could not be read. Check database permissions and connection health.</div> : storageCategories.length === 0 ? <p className="mt-5 text-xs text-gray-500">No table storage information is available yet.</p> : <>
              <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-gray-100" role="img" aria-label="Share of measured table storage by category">
                {storageCategories.map((category, index) => {
                  const tableTotal = storageCategories.reduce((sum, item) => sum + item.bytes, 0);
                  const share = tableTotal ? (category.bytes / tableTotal) * 100 : 0;
                  return <div key={category.name} title={`${category.name}: ${formatStorage(category.bytes)}`} className={STORAGE_COLORS[index % STORAGE_COLORS.length]} style={{ width: `${share}%` }} />;
                })}
              </div>
              <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {storageCategories.map((category, index) => {
                  const tableTotal = storageCategories.reduce((sum, item) => sum + item.bytes, 0);
                  const share = tableTotal ? (category.bytes / tableTotal) * 100 : 0;
                  return <div key={category.name} className="flex items-start gap-2.5"><span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm ${STORAGE_COLORS[index % STORAGE_COLORS.length]}`} /><div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-xs"><span className="font-medium text-gray-800">{category.name}</span><span className="shrink-0 text-gray-500">{share.toFixed(share >= 10 ? 0 : 1)}%</span></div><p className="mt-1 text-[11px] text-gray-500">{formatStorage(category.bytes)}</p></div></div>;
                })}
              </div>
              <p className="mt-5 border-t border-gray-100 pt-3 text-[10px] leading-4 text-gray-400">Category totals include PostgreSQL table and index storage. Some database-level overhead may not be assigned to an app category. Uploaded file contents stored by external file services are not part of PostgreSQL storage.</p>
            </>}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
          <div><h2 className="text-sm font-semibold text-gray-900">Tenant data footprint</h2><p className="mt-1 text-xs text-gray-500">Company status and user profile counts · updates on platform events and every 30 seconds.</p></div>
          <span className="text-[11px] text-gray-400">{companies.length} {companies.length === 1 ? "tenant" : "tenants"}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead><tr className="border-b border-gray-100 bg-gray-50/70 text-[10px] uppercase tracking-wider text-gray-400"><th className="px-5 py-3 font-semibold">Company</th><th className="px-5 py-3 font-semibold">User profiles</th><th className="px-5 py-3 font-semibold">Plan</th><th className="px-5 py-3 font-semibold">Created</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Tenant ID</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {companies.map((company) => <tr key={company.id} className="hover:bg-gray-50/70">
                <td className="px-5 py-3.5"><Link href={`/admin/companies/${company.id}`} className="text-sm font-medium text-gray-900 hover:text-violet-700">{company.name}</Link><p className="mt-0.5 text-[11px] text-gray-400">{company.slug}</p></td>
                <td className="px-5 py-3.5"><span className="inline-flex min-w-8 justify-center rounded-md bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-800">{company._count.users}</span></td>
                <td className="px-5 py-3.5 text-xs text-gray-700">{planLabel(company.plan)}</td>
                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-gray-500">{formatPlatformDate(company.createdAt)}</td>
                <td className="px-5 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${platformStatusClass(company.isLocked ? "LOCKED" : company.isActive ? "ACTIVE" : "INACTIVE")}`}>{company.isLocked ? "LOCKED" : company.isActive ? "ACTIVE" : platformStatusLabel("INACTIVE")}</span></td>
                <td className="px-5 py-3.5 font-mono text-[10px] text-gray-400">{company.id}</td>
              </tr>)}
              {companies.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-500">No tenant records are in the database yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
