import Link from "next/link";
import { AlertTriangle, Building2, Gauge, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { getPlan } from "@/lib/subscription-plans";
import {
  platformStatusClass,
  platformStatusLabel,
  requirePlatformAdmin,
} from "@/lib/platform-control";

import { UsageAdminTable } from "@/components/admin/usage-admin-table";

function allowanceLabel(maxEmployees: number) {
  return maxEmployees >= 999_999 ? "Unlimited" : maxEmployees.toLocaleString("en-NG");
}

export default async function PlatformUsagePage() {
  await requirePlatformAdmin();

  const companies = await prisma.company.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: { name: "asc" },
  });

  const rows = companies
    .map((company) => {
      const plan = getPlan(company.plan);
      const users = company._count.users;
      const unlimited = plan.maxEmployees >= 999_999;
      const percent = unlimited
        ? 0
        : Math.round((users / Math.max(plan.maxEmployees, 1)) * 100);
      const status = unlimited
        ? company.subscriptionStatus
        : users > plan.maxEmployees
          ? "OVER LIMIT"
          : users === plan.maxEmployees
            ? "AT LIMIT"
            : company.subscriptionStatus;
      return {
        id: company.id,
        name: company.name,
        slug: company.slug,
        plan: company.plan,
        subscriptionStatus: company.subscriptionStatus,
        isLocked: company.isLocked,
        isActive: company.isActive,
        users,
        allowance: unlimited ? null : plan.maxEmployees,
        percent,
        status,
      };
    })
    .sort((a, b) => {
      const rank = (s: string) => (s === "OVER LIMIT" ? 2 : s === "AT LIMIT" ? 1 : 0);
      return rank(b.status) - rank(a.status) || b.percent - a.percent;
    });

  const totalUsers = rows.reduce((sum, row) => sum + row.users, 0);
  const overLimit = rows.filter((row) => row.status === "OVER LIMIT").length;
  const atLimit = rows.filter((row) => row.status === "AT LIMIT").length;
  const average = rows.length
    ? Math.round(rows.reduce((sum, row) => sum + row.percent, 0) / rows.length)
    : 0;

  return (
    <div className="w-full space-y-5">
      <PageLiveRefresh
        types={[
          "subscription_updated",
          "employee_updated",
          "dashboard_updated",
          "settings_updated",
        ]}
      />
      <PageHeader
        title="Usage & metered billing"
        description="Tenant user counts compared with subscription plan allowances. Open a tenant to adjust allowance and billing actions."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tenants" value={rows.length} icon={Building2} />
        <StatCard label="User profiles" value={totalUsers} icon={Users} />
        <StatCard label="At or over limit" value={overLimit + atLimit} icon={AlertTriangle} />
        <StatCard label="Average utilisation" value={`${average}%`} icon={Gauge} />
      </div>

      <UsageAdminTable rows={rows} />
    </div>
  );
}
