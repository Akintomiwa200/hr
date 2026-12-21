import type { Prisma } from "@prisma/client";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/auth";
import { isRestrictedPlatformStaff } from "@/lib/platform-api-access";
import {
  canApproveLeave,
  canManageEmployees,
  canViewTeamScope,
  normalizeRole,
} from "@/lib/roles";
import { fullName } from "@/lib/utils";
import type { NavNotification, NavSummary } from "@/lib/nav-summary-types";
import {
  getCompanyScope,
  employeeCompanyWhere,
  announcementCompanyWhere,
} from "@/lib/company-scope";
import {
  getComputedNotificationReads,
  getUserNotifications,
  getUnreadNotificationCount,
  isNotificationEnabled,
  notificationToNavItem,
  parseUserPreferences,
} from "@/lib/notifications";
import { isResignationAdmin } from "@/lib/resignation/access";
import { resignationStatusLabel } from "@/lib/resignation/service";

export type { NavNotification, NavSummary, NavTeamMember } from "@/lib/nav-summary-types";

const RECENT_DAYS = 14;
const FEED_LIMIT = 60;

function daysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export type NotificationFeed = {
  items: NavNotification[];
  unreadCount: number;
  pendingLeaveCount: number;
  pendingResignationCount: number;
};

/**
 * Builds the complete notification feed for the current user: persisted
 * `Notification` rows plus notifications that are derived from live data
 * (pending leave, announcements, payroll, attendance, appraisals, …).
 * Read state for derived items is merged in from `NotificationRead`.
 */
export async function getNotificationFeed(session: SessionUser): Promise<NotificationFeed> {
  if (isRestrictedPlatformStaff(session)) {
    const [notifications, unreadCount] = await Promise.all([
      getUserNotifications(session.id, FEED_LIMIT),
      getUnreadNotificationCount(session.id),
    ]);
    return { items: notifications.map((item) => ({ ...notificationToNavItem(item), persistent: true })), unreadCount, pendingLeaveCount: 0, pendingResignationCount: 0 };
  }
  const role = normalizeRole(session.role);
  const scope = getCompanyScope(session);
  const orgEmployee = employeeCompanyWhere(scope);
  const since = daysAgo(RECENT_DAYS);
  const today = startOfDay();
  const isApprover = canApproveLeave(role);
  const teamScope = canViewTeamScope(role) && session.employeeId;
  const isResignationApprover =
    isResignationAdmin(role) ||
    (role === "MANAGER" && Boolean(session.employeeId));

  const pendingResignationWhere: Prisma.ResignationWhereInput | null = !isResignationApprover
    ? null
    : isResignationAdmin(role)
      ? {
          status: { in: ["PENDING_MANAGER", "PENDING_HR"] },
          ...(session.companyId ? { companyId: session.companyId } : {}),
        }
      : session.employeeId
        ? {
            status: "PENDING_MANAGER" as const,
            OR: [
              { managerId: session.employeeId },
              {
                employee: {
                  OR: [
                    { managerId: session.employeeId },
                    { managers: { some: { id: session.employeeId } } },
                  ],
                },
              },
            ],
          }
        : null;

  const teamWhere =
    session.employeeId && role === "MANAGER"
      ? { managerId: session.employeeId, status: "ACTIVE" as const, ...orgEmployee }
      : null;

  const [
    userPrefs,
    dbNotifications,
    unreadDbCount,
    recentAnnouncements,
    pendingLeaves,
    myLeaveUpdates,
    recentPayroll,
    teamAbsentToday,
    teamLateToday,
    pendingManagerAppraisals,
    myAppraisalUpdates,
    pendingResignations,
    myResignationUpdates,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.id },
      select: { preferences: true },
    }),
    getUserNotifications(session.id, FEED_LIMIT),
    getUnreadNotificationCount(session.id),
    prisma.announcement.findMany({
      where: { createdAt: { gte: since }, ...announcementCompanyWhere(scope) },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    isApprover
      ? prisma.leaveRequest.findMany({
          where: {
            status: "PENDING",
            employee: {
              ...orgEmployee,
              ...(session.employeeId &&
              role === "MANAGER"
                ? { managerId: session.employeeId }
                : {}),
            },
          },
          include: { employee: true },
          orderBy: { createdAt: "desc" },
          take: 8,
        })
      : Promise.resolve([]),
    session.employeeId
      ? prisma.leaveRequest.findMany({
          where: {
            employeeId: session.employeeId,
            updatedAt: { gte: since },
            status: { in: ["APPROVED", "REJECTED"] },
          },
          orderBy: { updatedAt: "desc" },
          take: 3,
        })
      : Promise.resolve([]),
    session.employeeId
      ? prisma.payrollRecord.findMany({
          where: {
            employeeId: session.employeeId,
            status: { in: ["PROCESSED", "PAID"] },
            createdAt: { gte: since },
          },
          orderBy: { createdAt: "desc" },
          take: 2,
        })
      : Promise.resolve([]),
    teamWhere
      ? prisma.attendance.findMany({
          where: {
            date: { gte: today },
            status: "ABSENT",
            employee: teamWhere,
          },
          include: { employee: true },
          take: 5,
        })
      : Promise.resolve([]),
    teamWhere
      ? prisma.attendance.findMany({
          where: {
            date: { gte: today },
            status: "LATE",
            employee: teamWhere,
          },
          include: { employee: true },
          take: 5,
        })
      : Promise.resolve([]),
    teamScope && session.employeeId
      ? prisma.performanceAppraisal.findMany({
          where: {
            status: "MANAGER_REVIEW",
            managerId: session.employeeId,
            employee: orgEmployee,
          },
          include: { employee: true, cycle: true },
          orderBy: { selfSubmittedAt: "desc" },
          take: 6,
        })
      : role === "HR" || role === "COMPANY_ADMIN"
        ? prisma.performanceAppraisal.findMany({
            where: { status: "MANAGER_REVIEW", employee: orgEmployee },
            include: { employee: true, cycle: true },
            orderBy: { selfSubmittedAt: "desc" },
            take: 6,
          })
        : Promise.resolve([]),
    session.employeeId
      ? prisma.performanceAppraisal.findMany({
          where: {
            employeeId: session.employeeId,
            updatedAt: { gte: since },
            status: { in: ["MANAGER_REVIEW", "COMPLETED"] },
          },
          include: { cycle: true },
          orderBy: { updatedAt: "desc" },
          take: 3,
        })
      : Promise.resolve([]),
    pendingResignationWhere
      ? prisma.resignation.findMany({
          where: pendingResignationWhere,
          include: { employee: true },
          orderBy: { createdAt: "desc" },
          take: 8,
        })
      : Promise.resolve([]),
    session.employeeId
      ? prisma.resignation.findMany({
          where: {
            employeeId: session.employeeId,
            updatedAt: { gte: since },
            status: { in: ["APPROVED", "REJECTED", "WITHDRAWN", "COMPLETED"] },
          },
          orderBy: { updatedAt: "desc" },
          take: 3,
        })
      : Promise.resolve([]),
  ]);

  const preferences = parseUserPreferences(userPrefs?.preferences);

  const notifications: NavNotification[] = dbNotifications.map((n) => ({
    ...notificationToNavItem(n),
    readAt: n.readAt?.toISOString() ?? null,
    persistent: true,
  }));

  const addComputed = (item: NavNotification) => {
    if (!isNotificationEnabled(preferences, item.type)) return;
    if (notifications.some((n) => n.id === item.id)) return;
    notifications.push(item);
  };

  for (const leave of pendingLeaves) {
    addComputed({
      id: `leave-${leave.id}`,
      type: "leave",
      title: "Leave approval needed",
      message: `${fullName(leave.employee.firstName, leave.employee.lastName)} requested ${leave.type.toLowerCase()} leave`,
      href: "/leave",
      createdAt: leave.createdAt.toISOString(),
    });
  }

  for (const leave of myLeaveUpdates) {
    addComputed({
      id: `my-leave-${leave.id}`,
      type: "leave",
      title: `Leave ${leave.status.toLowerCase()}`,
      message: `Your ${leave.type.toLowerCase()} leave request was ${leave.status.toLowerCase()}`,
      href: "/leave",
      createdAt: leave.updatedAt.toISOString(),
    });
  }

  for (const record of recentPayroll) {
    addComputed({
      id: `payroll-${record.id}`,
      type: "payroll",
      title: "Payslip available",
      message: `Payroll for ${new Date(record.periodStart).toLocaleDateString()} is ready to view`,
      href: "/payroll",
      createdAt: (record.paidAt ?? record.createdAt).toISOString(),
    });
  }

  for (const announcement of recentAnnouncements) {
    addComputed({
      id: `announcement-${announcement.id}`,
      type: "announcement",
      title: announcement.title,
      message: announcement.content.slice(0, 120),
      href: "/announcements",
      createdAt: announcement.createdAt.toISOString(),
    });
  }

  for (const row of teamAbsentToday) {
    addComputed({
      id: `attendance-absent-${row.id}`,
      type: "attendance",
      title: "Absent today",
      message: `${fullName(row.employee.firstName, row.employee.lastName)} is marked absent`,
      href: "/attendance",
      createdAt: row.date.toISOString(),
    });
  }

  for (const row of teamLateToday) {
    addComputed({
      id: `attendance-late-${row.id}`,
      type: "attendance",
      title: "Late arrival",
      message: `${fullName(row.employee.firstName, row.employee.lastName)} checked in late`,
      href: "/attendance",
      createdAt: row.date.toISOString(),
    });
  }

  for (const appraisal of pendingManagerAppraisals) {
    addComputed({
      id: `performance-${appraisal.id}`,
      type: "performance",
      title: "Review pending",
      message: `${fullName(appraisal.employee.firstName, appraisal.employee.lastName)} — ${appraisal.cycle.name} awaits manager review`,
      href: `/performance/appraisals/${appraisal.id}`,
      createdAt: (appraisal.selfSubmittedAt ?? appraisal.updatedAt).toISOString(),
    });
  }

  for (const appraisal of myAppraisalUpdates) {
    if (appraisal.status === "COMPLETED") {
      addComputed({
        id: `my-performance-done-${appraisal.id}`,
        type: "performance",
        title: "Review completed",
        message: `Your ${appraisal.cycle.name} review is complete${appraisal.overallRating ? ` — ${appraisal.overallRating}/5` : ""}`,
        href: `/performance/appraisals/${appraisal.id}`,
        createdAt: (appraisal.completedAt ?? appraisal.updatedAt).toISOString(),
      });
    } else if (appraisal.status === "MANAGER_REVIEW" && appraisal.selfSubmittedAt) {
      addComputed({
        id: `my-performance-wait-${appraisal.id}`,
        type: "performance",
        title: "Self-appraisal submitted",
        message: `${appraisal.cycle.name} is with your manager for review`,
        href: `/performance/appraisals/${appraisal.id}`,
        createdAt: appraisal.selfSubmittedAt.toISOString(),
      });
    }
  }

  for (const resignation of pendingResignations) {
    const managerStage = resignation.status === "PENDING_MANAGER";
    addComputed({
      id: `resignation-${resignation.id}`,
      type: "resignation",
      title: managerStage
        ? "Resignation endorsement needed"
        : "Resignation approval needed",
      message: `${fullName(
        resignation.employee.firstName,
        resignation.employee.lastName,
        resignation.employee.middleName
      )} resigned — last working day ${resignation.lastWorkingDay.toLocaleDateString()}`,
      href: `/resignation/${resignation.id}`,
      createdAt: resignation.createdAt.toISOString(),
    });
  }

  for (const resignation of myResignationUpdates) {
    addComputed({
      id: `my-resignation-${resignation.id}`,
      type: "resignation",
      title: `Resignation ${resignationStatusLabel(resignation.status).toLowerCase()}`,
      message: `Your resignation request is now ${resignationStatusLabel(
        resignation.status
      ).toLowerCase()}`,
      href: `/resignation/${resignation.id}`,
      createdAt: resignation.updatedAt.toISOString(),
    });
  }

  const computedKeys = notifications.filter((n) => !n.persistent).map((n) => n.id);
  if (computedKeys.length > 0) {
    const reads = await getComputedNotificationReads(session.id, computedKeys);
    for (const item of notifications) {
      if (!item.persistent) item.readAt = reads.get(item.id) ?? null;
    }
  }

  notifications.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const unreadComputed = notifications.filter(
    (n) => !n.persistent && !n.readAt
  ).length;

  return {
    items: notifications,
    unreadCount: unreadDbCount + unreadComputed,
    pendingLeaveCount: pendingLeaves.length,
    pendingResignationCount: pendingResignations.length,
  };
}

export async function getNavSummary(session: SessionUser): Promise<NavSummary> {
  if (isRestrictedPlatformStaff(session)) {
    const [feed, pendingDemoRequestCount] = await Promise.all([
      getNotificationFeed(session),
      session.platformPermissions?.includes("platform.demo_requests.respond") && isDemoRequestModelReady()
        ? prisma.demoRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
    ]);
    return { notificationCount: feed.unreadCount, notifications: feed.items.slice(0, 12), teamMembers: [], teamOverflowCount: 0, pendingLeaveCount: 0, pendingResignationCount: 0, pendingDemoRequestCount, inviteHref: null, canInvite: false, messagesHref: "/help/contact" };
  }
  const role = normalizeRole(session.role);
  const scope = getCompanyScope(session);
  const orgEmployee = employeeCompanyWhere(scope);
  const canInvite = canManageEmployees(role);

  const [feed, teamMembers, departmentPeers, pendingDemoRequestCount] = await Promise.all([
    getNotificationFeed(session),
    canViewTeamScope(role) && session.employeeId
      ? prisma.employee.findMany({
          where: { managerId: session.employeeId, status: "ACTIVE", ...orgEmployee },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
            jobTitle: true,
          },
          orderBy: { firstName: "asc" },
          take: 6,
        })
      : Promise.resolve([]),
    session.employeeId
      ? prisma.employee
          .findUnique({
            where: { id: session.employeeId },
            select: { departmentId: true },
          })
          .then((currentEmployee) =>
            currentEmployee?.departmentId
              ? prisma.employee.findMany({
                  where: {
                    status: "ACTIVE",
                    id: { not: session.employeeId },
                    departmentId: currentEmployee.departmentId,
                    ...orgEmployee,
                  },
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    avatar: true,
                    jobTitle: true,
                  },
                  orderBy: { firstName: "asc" },
                  take: 6,
                })
              : []
          )
      : Promise.resolve([]),
    role === "SUPER_ADMIN" && isDemoRequestModelReady()
      ? prisma.demoRequest.count({ where: { status: "PENDING" } })
      : Promise.resolve(0),
  ]);

  const previewMembers =
    teamMembers.length > 0 ? teamMembers : departmentPeers;
  const teamOverflowCount = Math.max(previewMembers.length - 3, 0);

  return {
    notificationCount: feed.unreadCount,
    notifications: feed.items.slice(0, 12),
    teamMembers: previewMembers.slice(0, 3),
    teamOverflowCount,
    pendingLeaveCount: feed.pendingLeaveCount,
    pendingResignationCount: feed.pendingResignationCount,
    pendingDemoRequestCount,
    inviteHref: canInvite ? "/checklist/onboarding" : null,
    canInvite,
    messagesHref: "/help/contact",
  };
}
