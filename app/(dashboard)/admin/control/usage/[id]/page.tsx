import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CreditCard,
  Gauge,
  Lock,
  Mail,
  Shield,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader, StatCard } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { getPlan, planLabel, formatPlanPrice } from "@/lib/subscription-plans";
import {
  formatPlatformDate,
  platformStatusClass,
  platformStatusLabel,
  requirePlatformAdmin,
} from "@/lib/platform-control";
import { UsageTenantActions } from "@/components/admin/usage-tenant-actions";

function allowanceValue(maxEmployees: number) {
  return maxEmployees >= 999_999 ? null : maxEmployees;
}

function allowanceLabel(maxEmployees: number) {
  return maxEmployees >= 999_999 ? "Unlimited" : maxEmployees.toLocaleString("en-NG");
}

export default async function PlatformUsageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const [company, employeeCount] = await Promise.all([
    prisma.company.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    }),
    prisma.employee.count({ where: { user: { companyId: id } } }),
  ]);

  if (!company) notFound();

  const plan = getPlan(company.plan);
  const used = company._count.users;
  const allowance = allowanceValue(plan.maxEmployees);
  const unlimited = allowance === null;
  const remaining = unlimited ? null : Math.max(0, allowance - used);
  const overage = unlimited ? 0 : Math.max(0, used - allowance);
  const percent = unlimited ? 0 : Math.round((used / Math.max(allowance, 1)) * 100);
  const usageStatus = unlimited
    ? company.subscriptionStatus
    : used > allowance
      ? "OVER LIMIT"
      : used === allowance
        ? "AT LIMIT"
        : company.subscriptionStatus;

  const details = [
    { label: "Company", value: company.name },
    { label: "Slug", value: company.slug },
    { label: "Plan", value: planLabel(company.plan) },
    { label: "Subscription status", value: platformStatusLabel(company.subscriptionStatus) },
    { label: "Billing email", value: company.billingEmail ?? company.email ?? "—" },
    { label: "Trial ends", value: formatPlatformDate(company.trialEndsAt) },
    { label: "Current period ends", value: formatPlatformDate(company.currentPeriodEnd) },
    { label: "Workspace", value: company.isLocked ? "Locked" : company.isActive ? "Active" : "Inactive" },
  ];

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

      <Link
        href="/admin/control/usage"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-gray-500 hover:text-[#7B61FF]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to usage & metered billing
      </Link>

      <PageHeader
        title={company.name}
        description="Usage, plan allowance, and billing controls for this tenant."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${platformStatusClass(
                usageStatus
              )}`}
            >
              {platformStatusLabel(usageStatus)}
            </span>
            {company.isLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">
                <Lock className="h-3 w-3" />
                Locked
              </span>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="User profiles" value={used} icon={Users} trend="Counted against allowance" />
        <StatCard label="Plan allowance" value={allowanceLabel(plan.maxEmployees)} icon={Gauge} trend={planLabel(company.plan)} />
        <StatCard
          label={overage > 0 ? "Over limit by" : "Seats remaining"}
          value={unlimited ? "—" : overage > 0 ? overage : remaining ?? 0}
          icon={overage > 0 ? AlertTriangle : Shield}
          trend={unlimited ? "No cap on this plan" : overage > 0 ? "Action needed" : "Within allowance"}
        />
        <StatCard label="Monthly value" value={formatPlanPrice(plan)} icon={CreditCard} trend={company.subscriptionStatus} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-900">Usage summary</h2>
                <p className="mt-1 text-[12px] text-gray-500">
                  Live user-profile count compared with the selected plan allowance.
                </p>
              </div>
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">
                LIVE
              </span>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="font-medium text-gray-700">
                  {used.toLocaleString("en-NG")} used
                  {!unlimited && ` of ${allowanceLabel(plan.maxEmployees)}`}
                </span>
                <span className="text-gray-500">{unlimited ? "Unlimited" : `${percent}%`}</span>
              </div>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    unlimited
                      ? "bg-violet-500"
                      : percent >= 100
                        ? "bg-rose-500"
                        : percent >= 80
                          ? "bg-amber-500"
                          : "bg-violet-500"
                  }`}
                  style={{ width: `${unlimited ? 100 : Math.min(100, Math.max(0, percent))}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-gray-50 px-4 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">Employee records</p>
                  <p className="mt-1 text-lg font-semibold text-gray-900">{employeeCount}</p>
                </div>
                <div className="rounded-xl bg-gray-50 px-4 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">User profiles</p>
                  <p className="mt-1 text-lg font-semibold text-gray-900">{used}</p>
                </div>
                <div className="rounded-xl bg-gray-50 px-4 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">Billing state</p>
                  <p className="mt-1 text-sm font-semibold text-gray-900">
                    {platformStatusLabel(company.subscriptionStatus)}
                  </p>
                </div>
              </div>

              {overage > 0 && (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="text-[12.5px] font-semibold text-rose-800">This tenant is over its plan allowance</p>
                    <p className="mt-0.5 text-[12px] text-rose-700">
                      {used.toLocaleString("en-NG")} user profiles are using a plan that allows {allowanceLabel(plan.maxEmployees)}.
                      Increase the plan or reduce active seats/users to bring usage back within limit.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <h2 className="text-[13px] font-semibold text-gray-900">Tenant details</h2>
            <p className="mt-1 text-[12px] text-gray-500">Billing and account context for this usage record.</p>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {details.map((detail) => (
                <div key={detail.label} className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-wide text-gray-400">{detail.label}</dt>
                  <dd className="mt-0.5 break-words text-[12.5px] font-medium text-gray-800">{detail.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href={`/admin/companies/${company.id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <Building2 className="h-3.5 w-3.5" />
                Open company
              </Link>
              <Link
                href={`/admin/companies/${company.id}/billing`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Billing page
              </Link>
              <Link
                href={`/admin/companies/${company.id}/users`}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
              >
                <Users className="h-3.5 w-3.5" />
                Manage users
              </Link>
              {(company.billingEmail || company.email) && (
                <a
                  href={`mailto:${company.billingEmail ?? company.email ?? ""}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email billing contact
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="xl:col-span-2">
          <UsageTenantActions
            companyId={company.id}
            companyName={company.name}
            plan={company.plan}
            subscriptionStatus={company.subscriptionStatus}
            billingEmail={company.billingEmail}
            isActive={company.isActive}
            isLocked={company.isLocked}
            usedSeats={used}
            allowance={allowance}
          />
        </div>
      </div>
    </div>
  );
}
