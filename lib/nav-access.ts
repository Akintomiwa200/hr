import type { SessionUser } from "@/lib/auth";
import {
  getNavSections,
  getSettingsNavItem,
  isNavMatch,
  type NavItem,
  type NavSubItem,
} from "@/lib/dashboard-nav";
import { canAccessNavItem } from "@/lib/permissions";
import { hasRole } from "@/lib/roles";

type AnyNavItem = NavItem | NavSubItem;

function pathOnly(href: string) {
  return href.split("?")[0];
}

/**
 * Server-side route guard for sidebar modules. This runs in the dashboard
 * layout so a custom role can be granted a module that its base role normally
 * cannot open, and so explicitly removed modules cannot be reached by typing
 * the URL either.
 *
 * Returns a redirect target when the current route belongs to a denied module.
 */
export function getNavAccessRedirect(
  session: SessionUser,
  pathname: string
): string | null {
  // Employees can always open their own profile and its sub-pages.
  if (
    session.employeeId &&
    (pathname === `/employees/${session.employeeId}` ||
      pathname.startsWith(`/employees/${session.employeeId}/`))
  ) {
    return null;
  }

  const topLevel: NavItem[] = getNavSections(
    session.role,
    session.permissions
  ).flatMap((section) => section.items);
  const settingsItem = getSettingsNavItem(session.role);
  if (settingsItem) topLevel.push(settingsItem);

  const matches: AnyNavItem[] = [];
  const visit = (item: AnyNavItem) => {
    if (isNavMatch(pathname, item)) matches.push(item);
    item.subItems?.forEach(visit);
  };
  topLevel.forEach(visit);

  if (matches.length === 0) return null;

  // The most specific route wins, so a denied child cannot be reached through
  // an allowed parent that shares the same prefix.
  const longestHref = Math.max(...matches.map((item) => pathOnly(item.href).length));
  const bestMatches = matches.filter(
    (item) => pathOnly(item.href).length === longestHref
  );

  const allowed = bestMatches.some((item) =>
    canAccessNavItem(session, item.id, hasRole(session.role, item.roles))
  );

  return allowed ? null : "/dashboard";
}
