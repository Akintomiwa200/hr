import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  getHrDashboardData,
  getCompanyAdminDashboardData,
  getManagerDashboardData,
  getEmployeeDashboardData,
  getSuperAdminDashboardData,
} from "@/lib/dashboard-data";
import { getUpcomingCalendarEvents } from "@/lib/calendar-summary";
import { parseDashboardRangeKey } from "@/lib/dashboard-date-range";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { isRestrictedPlatformStaff } from "@/lib/platform-api-access";
import { RestrictedPlatformDashboard } from "@/components/admin/restricted-platform-dashboard";
import {
  HrDashboard,
  CompanyAdminDashboard,
  ManagerDashboard,
  EmployeeDashboard,
  SuperAdminDashboard,
} from "@/components/dashboard/role-dashboards";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { range } = await searchParams;
  const rangeKey = parseDashboardRangeKey(range);
  // Greet people by their first name only, even if a legacy/imported record
  // stored more than one name in the firstName column.
  const userName = session.firstName?.trim().split(/\s+/)[0] || "User";

  const sessionContext = {
    role: session.role,
    employeeId: session.employeeId,
    companyId: session.companyId,
    userId: session.id,
  };

  if (session.role === "SUPER_ADMIN") {
    if (isRestrictedPlatformStaff(session)) {
      return <RestrictedPlatformDashboard name={userName} roleLabel={session.platformRoleLabel ?? "Platform staff"} permissions={session.platformPermissions ?? []} />;
    }
    const data = await getSuperAdminDashboardData();
    return <><PageLiveRefresh types={["dashboard_updated", "subscription_updated", "audit_updated", "support_updated"]} /><SuperAdminDashboard data={data} userName={userName} /></>;
  }

  if (session.role === "COMPANY_ADMIN") {
    const [data, upcomingEvents] = await Promise.all([
      getCompanyAdminDashboardData(rangeKey, session.companyId),
      getUpcomingCalendarEvents(sessionContext),
    ]);
    return <CompanyAdminDashboard data={data} userName={userName} upcomingEvents={upcomingEvents} />;
  }

  if (session.role === "HR") {
    const [data, upcomingEvents] = await Promise.all([
      getHrDashboardData(rangeKey, session.companyId),
      getUpcomingCalendarEvents(sessionContext),
    ]);
    return <HrDashboard data={data} userName={userName} upcomingEvents={upcomingEvents} />;
  }

  if (session.role === "MANAGER") {
    if (!session.employeeId) {
      return (
        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-6 text-sm text-amber-900">
          Your manager account is missing an employee profile. Ask HR to link your user to an
          employee record, then sign in again.
        </div>
      );
    }
    const [data, upcomingEvents] = await Promise.all([
      getManagerDashboardData(session.employeeId, rangeKey),
      getUpcomingCalendarEvents(sessionContext),
    ]);
    return (
      <ManagerDashboard data={data} userName={userName} upcomingEvents={upcomingEvents} />
    );
  }

  if (session.role === "SUPERVISOR") {
    if (!session.employeeId) {
      return (
        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-6 text-sm text-amber-900">
          Your supervisor account is missing an employee profile. Ask HR to link your user to an
          employee record, then sign in again.
        </div>
      );
    }
    const [data, upcomingEvents] = await Promise.all([
      getEmployeeDashboardData(session.employeeId, rangeKey),
      getUpcomingCalendarEvents(sessionContext),
    ]);
    return (
      <EmployeeDashboard data={data} userName={userName} upcomingEvents={upcomingEvents} />
    );
  }

  if (session.role === "EMPLOYEE") {
    if (!session.employeeId) {
      return (
        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-6 text-sm text-amber-900">
          Your employee profile could not be loaded. Contact HR for help.
        </div>
      );
    }
    const [data, upcomingEvents] = await Promise.all([
      getEmployeeDashboardData(session.employeeId, rangeKey),
      getUpcomingCalendarEvents(sessionContext),
    ]);
    return (
      <EmployeeDashboard data={data} userName={userName} upcomingEvents={upcomingEvents} />
    );
  }

  redirect("/login");
}
