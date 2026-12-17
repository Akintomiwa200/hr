import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Cpu,
  Database,
  Gauge,
  Server,
  Timer,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { HealthLiveRefresh } from "@/components/admin/health-live-refresh";
import { formatPlatformDateTime, requirePlatformAdmin } from "@/lib/platform-control";

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default async function PlatformHealthPage() {
  await requirePlatformAdmin();

  let connected = false;
  let queryError: string | null = null;
  try {
    await prisma.$queryRaw`SELECT 1`;
    connected = true;
  } catch (error) {
    connected = false;
    queryError = error instanceof Error ? error.message : "Database query failed";
  }

  const memory = process.memoryUsage();
  const uptimeMinutes = Math.floor(process.uptime() / 60);
  const uptimeLabel = uptimeMinutes >= 60
    ? `${Math.floor(uptimeMinutes / 60)}h ${uptimeMinutes % 60}m`
    : `${uptimeMinutes}m`;
  const heapPercent = memory.heapTotal ? Math.min(100, Math.round((memory.heapUsed / memory.heapTotal) * 100)) : 0;
  const healthItems = [
    {
      title: "Web application",
      explanation: `Node.js ${process.version} · ${process.platform} ${process.arch}`,
      status: "Running",
      ok: true,
      icon: Server,
    },
    {
      title: "Database connection",
      explanation: connected
        ? "A live query completed successfully against the configured database."
        : queryError ?? "The database query did not complete.",
      status: connected ? "Connected" : "Needs attention",
      ok: connected,
      icon: Database,
    },
    {
      title: "Application memory",
      explanation: `${formatBytes(memory.rss)} resident · ${formatBytes(memory.heapUsed)} of ${formatBytes(memory.heapTotal)} JavaScript heap in use`,
      status: `${heapPercent}% heap used`,
      ok: true,
      icon: Cpu,
    },
    {
      title: "Process uptime",
      explanation: "Time since this application process last started.",
      status: uptimeLabel,
      ok: true,
      icon: Timer,
    },
  ];
  const allHealthy = healthItems.every((item) => item.ok);

  return (
    <div className="w-full space-y-6">
      <HealthLiveRefresh />
      <PageHeader
        title="System health & uptime"
        description="A live view of the application process and the database connection it depends on."
      />

      <section className={`overflow-hidden rounded-2xl border ${allHealthy ? "border-emerald-200 bg-emerald-50/60" : "border-rose-200 bg-rose-50/60"}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7">
          <div className="flex items-center gap-4">
            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${allHealthy ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
              {allHealthy ? <CheckCircle2 className="h-6 w-6" /> : <CircleAlert className="h-6 w-6" />}
            </div>
            <div>
              <p className={`text-lg font-semibold ${allHealthy ? "text-emerald-950" : "text-rose-950"}`}>
                {allHealthy ? "Everything is responding" : "A check needs attention"}
              </p>
              <p className="mt-1 text-sm text-gray-600">{healthItems.filter((item) => item.ok).length} of {healthItems.length} application checks are healthy.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/80 px-3 py-2 text-xs font-medium text-gray-600">
            <span className={`h-2 w-2 rounded-full ${allHealthy ? "animate-pulse bg-emerald-500" : "bg-rose-500"}`} />
            Live · checked {formatPlatformDateTime(new Date())}
          </div>
        </div>
        <div className="grid border-t border-white/80 bg-white/60 sm:grid-cols-3">
          <div className="px-5 py-4 sm:px-7"><p className="text-xs text-gray-500">Process running for</p><p className="mt-1 text-xl font-semibold text-gray-900">{uptimeLabel}</p></div>
          <div className="border-t border-gray-100 px-5 py-4 sm:border-l sm:border-t-0 sm:px-7"><p className="text-xs text-gray-500">Heap in use</p><div className="mt-2 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-violet-600" style={{ width: `${heapPercent}%` }} /></div><span className="text-sm font-semibold text-gray-800">{heapPercent}%</span></div></div>
          <div className="border-t border-gray-100 px-5 py-4 sm:border-l sm:border-t-0 sm:px-7"><p className="text-xs text-gray-500">Runtime environment</p><p className="mt-1 text-sm font-semibold text-gray-900">{process.env.NODE_ENV ?? "development"}<span className="font-normal text-gray-500"> · {process.env.VERCEL ? "Vercel" : "Self-managed"}</span></p></div>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
          <div><h2 className="text-sm font-semibold text-gray-900">What these checks mean</h2><p className="mt-1 text-xs text-gray-500">The page refreshes every 30 seconds and when platform events arrive.</p></div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-600"><Activity className="h-3.5 w-3.5" /> LIVE MONITOR</span>
        </div>
        <div className="grid gap-px bg-gray-100 md:grid-cols-2">
          {healthItems.map((item) => {
            const Icon = item.icon;
            return <article key={item.title} className="flex gap-4 bg-white p-5 sm:p-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600"><Icon className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-gray-900">{item.title}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{item.status}</span></div>
                <p className="mt-2 break-words text-xs leading-5 text-gray-600">{item.explanation}</p>
                {item.title === "Application memory" && <div className="mt-3 flex items-center gap-2 text-[11px] text-gray-500"><Gauge className="h-3.5 w-3.5" /> Resident memory includes the process and its loaded libraries.</div>}
              </div>
            </article>;
          })}
        </div>
      </section>
    </div>
  );
}
