export function DashboardSkeleton({ fullScreen = false }: { fullScreen?: boolean }) {
  return <div role="status" aria-label="Preparing dashboard" aria-busy="true" className={`animate-pulse bg-gray-50 motion-reduce:animate-none ${fullScreen ? "fixed inset-0 z-[9999] flex min-h-dvh overflow-hidden" : "w-full"}`}>
    {fullScreen && <aside aria-hidden="true" className="hidden w-60 shrink-0 space-y-5 border-r border-gray-200 bg-white p-5 lg:block">
      <div className="mb-8 h-9 w-32 rounded-lg bg-violet-100" />
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3"><div className="h-8 w-8 rounded-lg bg-gray-100" /><div className="h-3 flex-1 rounded bg-gray-100" /></div>)}
    </aside>}
    <div className="w-full space-y-6 p-4 sm:p-6" aria-hidden="true">
      <div className="space-y-3"><div className="h-7 w-52 rounded-lg bg-gray-200" /><div className="h-4 w-72 max-w-full rounded bg-gray-100" /></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5"><div className="h-4 w-24 rounded bg-gray-100" /><div className="h-8 w-20 rounded bg-gray-200" /></div>)}
      </div>
      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6"><div className="h-5 w-40 rounded bg-gray-200" /><div className="h-32 rounded-xl bg-gray-100" /><div className="h-4 w-2/3 rounded bg-gray-100" /></div>
    </div>
  </div>;
}
