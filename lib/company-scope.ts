import type { Prisma } from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { isSuperAdmin, normalizeRole } from "@/lib/roles";
import { isRestrictedPlatformStaff } from "@/lib/platform-api-access";

export type CompanyScope = {
  companyId: string | null;
  isPlatformAdmin: boolean;
};

export function getCompanyScope(session: SessionUser): CompanyScope {
  const role = normalizeRole(session.role);
  return {
    companyId: session.companyId ?? null,
    isPlatformAdmin: isSuperAdmin(role) && !isRestrictedPlatformStaff(session),
  };
}

/** Employees belonging to the session company (via User.companyId). */
export function employeeCompanyWhere(
  scope: CompanyScope
): Prisma.EmployeeWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { id: "__no_company__" };
  return { user: { companyId: scope.companyId } };
}

export function announcementCompanyWhere(
  scope: CompanyScope
): Prisma.AnnouncementWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

export function holidayCompanyWhere(scope: CompanyScope): Prisma.HolidayWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

export function departmentCompanyWhere(
  scope: CompanyScope
): Prisma.DepartmentWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

export function deviceCompanyWhere(
  scope: CompanyScope
): Prisma.AttendanceDeviceWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { companyId: scope.companyId };
}

export function branchCompanyWhere(scope: CompanyScope): Prisma.BranchWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { companyId: scope.companyId };
}

export function requireOrgCompanyId(scope: CompanyScope): string | null {
  if (scope.companyId) return scope.companyId;
  return null;
}

export function folderCompanyWhere(scope: CompanyScope): Prisma.DocumentFolderWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

export function portalTemplateCompanyWhere(
  scope: CompanyScope
): Prisma.PortalTemplateWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

export function portalDocumentCompanyWhere(
  scope: CompanyScope
): Prisma.PortalDocumentWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}

/**
 * Checklists are strictly per-company. Platform admins without a company can
 * see everything; everyone else only sees rows owned by their own company.
 */
export function checklistCompanyWhere(scope: CompanyScope): Prisma.ChecklistTemplateWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { companyId: "__none__" };
  return { companyId: scope.companyId };
}

/** Whether a company-owned record is visible to the current scope. */
export function companyMatchesScope(
  scope: CompanyScope,
  companyId: string | null
): boolean {
  if (scope.isPlatformAdmin && !scope.companyId) return true;
  if (!scope.companyId) return false;
  return companyId === scope.companyId;
}

export function noteCompanyWhere(scope: CompanyScope): Prisma.NoteWhereInput {
  if (scope.isPlatformAdmin && !scope.companyId) return {};
  if (!scope.companyId) return { OR: [{ companyId: null }, { companyId: scope.companyId }] };
  return { OR: [{ companyId: scope.companyId }, { companyId: null }] };
}
