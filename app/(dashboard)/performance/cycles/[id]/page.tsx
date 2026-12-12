import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { canManagePerformance } from "@/lib/roles";
import { canAccessNavItem } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { parseJsonArray } from "@/lib/performance/access";
import { getPerformanceSettings } from "@/lib/performance/settings";
import { getCompanyScope, requireOrgCompanyId } from "@/lib/company-scope";
import { CycleDetailModule } from "@/components/performance/cycle-detail-module";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";

export default async function CycleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const roleAllowedCycles =
    session.role !== "EMPLOYEE" && session.role !== "SUPERVISOR";
  if (!canAccessNavItem(session, "review-cycle-setup", roleAllowedCycles))
    redirect("/performance");

  const canManage = Array.isArray(session.permissions)
    ? session.permissions.includes("review-cycle-setup")
    : canManagePerformance(session.role);

  const { id } = await params;
  const scope = getCompanyScope(session);
  const companyId = requireOrgCompanyId(scope);
  const cycle = await prisma.appraisalCycle.findUnique({
    where: { id, companyId: companyId ?? "__no_company__" },
    include: {
      kpis: { include: { kpi: true } },
      appraisals: {
        where: canManage ? undefined : {
          OR: [
            { employeeId: session.employeeId ?? "__none__" },
            { managerId: session.employeeId ?? "__none__" },
            { employee: { managerId: session.employeeId ?? "__none__" } },
          ],
        },
        include: {
          employee: { include: { department: true } },
          manager: true,
        },
        orderBy: { employee: { firstName: "asc" } },
      },
    },
  });
  if (!cycle) notFound();

  const deptIds = parseJsonArray(cycle.departmentIds);
  const departments =
    deptIds.length > 0
      ? await prisma.department.findMany({
          where: { id: { in: deptIds } },
          select: { id: true, name: true },
        })
      : [];

  const settings = await getPerformanceSettings(companyId);

  return (
    <div>
      <PageLiveRefresh
        types={["performance_updated", "appraisal_updated", "settings_updated"]}
        pollIntervalMs={4000}
      />
      <CycleDetailModule
        cycle={cycle}
        canManage={canManage}
        ratingScaleMax={settings.ratingScaleMax}
        departments={departments}
      />
    </div>
  );
}
