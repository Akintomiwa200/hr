import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

const destinations = [
  ["Companies", "/admin/companies", "platform.companies.view"],
  ["Users", "/admin/users", "platform.users.view"],
  ["Staff", "/admin/control/staff", "platform.staff.view"],
  ["Permissions", "/admin/control/permissions", "platform.rbac.view"],
  ["Billing", "/admin/billing", "platform.billing.view"],
  ["Usage", "/admin/control/usage", "platform.usage.view"],
  ["Requests", "/admin/control/demo-requests", "platform.demo_requests.respond"],
  ["Support", "/support", "platform.support.manage"],
  ["Health", "/admin/control/health", "platform.health.view"],
  ["Database", "/admin/control/database", "platform.database.view"],
  ["Activity", "/admin/activity", "platform.activity.view"],
  ["Audit", "/admin/control/audit-trail", "platform.audit.view"],
  ["Notes", "/notes", "platform.notes.use"],
  ["Delivery", "/admin/control/delivery-logs", "platform.delivery.view"],
] as const;

export function RestrictedPlatformDashboard({ name, roleLabel, permissions }: { name: string; roleLabel: string; permissions: string[] }) {
  const available = destinations.filter(([, , permission]) => permissions.includes(permission));
  return <div className="space-y-6">
    <header className="rounded-2xl border border-violet-100 bg-violet-50/60 p-6"><div className="flex items-center gap-2 text-violet-700"><ShieldCheck className="h-5 w-5" /><span className="text-xs font-semibold">{roleLabel}</span></div><h1 className="mt-3 text-2xl font-bold text-gray-900">Welcome, {name}</h1><p className="mt-1 text-sm text-gray-600">Open the platform tools available to your staff role.</p></header>
    <section><h2 className="mb-3 text-sm font-semibold text-gray-900">Your workspace</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{available.map(([label, href]) => <Link key={href} href={href} className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 text-sm font-semibold text-gray-800 hover:border-violet-300 hover:text-violet-700">{label}<ArrowRight className="h-4 w-4 text-gray-400" /></Link>)}</div></section>
  </div>;
}
