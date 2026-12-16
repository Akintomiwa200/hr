"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp, ChevronsUpDown, LogOut, Settings, UserRound, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@prisma/client";
import {
  brandIcon,
  getActiveNavId,
  getAllNavItems,
  getNavSections,
  getSettingsNavItem,
  isNavMatch,
  isNavItemVisible,
  type NavItem,
  type NavSubItem,
} from "@/lib/dashboard-nav";
import { roleWorkspaceLabel, roleLabel, canManageOrgContent } from "@/lib/roles";
import { useEffect, useState } from "react";
import { useAutoHideScrollbar } from "@/hooks/use-auto-hide-scrollbar";
import { useNavSummary } from "@/components/layout/nav-provider";

const SIDEBAR_WIDTH = 260;
const SIDEBAR_COLLAPSED_WIDTH = 72;

function containsActiveId(item: NavItem | NavSubItem, activeId: string | null): boolean {
  return item.id === activeId || Boolean(item.subItems?.some((child) => containsActiveId(child, activeId)));
}

function NestedNavItem({
  item, role, permissions, pathname, activeId, onNavigate, depth = 0,
}: {
  item: NavSubItem;
  role: Role;
  permissions?: string[];
  pathname: string;
  activeId: string | null;
  onNavigate?: () => void;
  depth?: number;
}) {
  const [isOpen, setIsOpen] = useState(
    activeId === item.id || Boolean(item.subItems?.some((child) => isNavMatch(pathname, child)))
  );
  const visibleChildren = item.subItems?.filter((child) => isNavItemVisible(role, permissions, child)) ?? [];
  const active = activeId === item.id || Boolean(item.subItems?.some((child) => containsActiveId(child, activeId))) || (!item.subItems?.length && isNavMatch(pathname, item));

  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    if (active) setIsOpen(true);
  }

  if (visibleChildren.length === 0) {
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        className={cn(
          "block rounded-md py-1.5 text-[12.5px] transition-colors",
          depth > 0 ? "px-2" : "px-3",
          active ? "bg-violet-50/50 font-medium text-violet-700" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
        )}
      >
        <span className="truncate">{item.label}</span>
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className={cn(
          "flex w-full items-center justify-between rounded-md py-1.5 text-left text-[12.5px] transition-colors",
          depth > 0 ? "px-2" : "px-3",
          active ? "font-medium text-violet-700" : "text-gray-600 hover:bg-gray-50"
        )}
      >
        <span className="truncate">{item.label}</span>
        <ChevronDown className={cn("ml-2 h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform", isOpen && "rotate-180")} />
      </button>
      {isOpen && (
        <div className="ml-2 space-y-0.5 border-l border-gray-100 pl-1">
          {visibleChildren.map((child) => (
            <NestedNavItem key={child.id} item={child} role={role} permissions={permissions} pathname={pathname} activeId={activeId} onNavigate={onNavigate} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function NavLink({
  item,
  isActive,
  badge,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  isActive: boolean;
  badge?: number;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;

  if (collapsed) {
    return (
      <Link
        href={item.href}
        title={item.label}
        onClick={onNavigate}
        className={cn(
          "relative flex items-center justify-center w-10 h-10 mx-auto rounded-lg transition-colors",
          isActive
            ? "bg-violet-50 text-violet-700"
            : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
        )}
      >
        <Icon className="w-[18px] h-[18px]" />
        {badge != null && badge > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-violet-600 ring-2 ring-white" />
        )}
      </Link>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={cn(
        "flex items-center gap-3 px-3 py-2 text-[13px] rounded-lg transition-colors",
        isActive
          ? "bg-violet-50 text-violet-700 font-medium"
          : "text-gray-600 hover:bg-gray-50"
      )}
    >
      <Icon
        className={cn(
          "w-[18px] h-[18px] shrink-0",
          isActive ? "text-violet-600" : "text-gray-500"
        )}
      />
      <span className="truncate flex-1">{item.label}</span>
      {badge != null && badge > 0 && (
        <span className="shrink-0 min-w-[20px] h-5 px-1.5 flex items-center justify-center text-[11px] font-semibold rounded-full bg-gray-100 text-gray-600">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}


function NavCollapsible({
  item,
  isActive,
  collapsed,
  activeId,
  pathname,
  role,
  permissions,
  bonusesEnabled,
  notificationCount,
  pendingLeaveCount,
  onNavigate,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed?: boolean;
  activeId: string | null;
  pathname: string;
  role: Role;
  permissions?: string[];
  bonusesEnabled: boolean;
  notificationCount: number;
  pendingLeaveCount: number;
  onNavigate?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(isActive);
  const Icon = item.icon;

  // Re-open if it becomes active from outside
  const [prevIsActive, setPrevIsActive] = useState(isActive);
  if (prevIsActive !== isActive) {
    setPrevIsActive(isActive);
    if (isActive) setIsOpen(true);
  }

  if (collapsed) {
    return (
      <NavLink
        item={item}
        isActive={isActive}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "w-full flex items-center justify-between px-3 py-2 text-[13px] rounded-lg transition-colors",
          isActive
            ? "bg-violet-50 text-violet-700 font-medium"
            : "text-gray-600 hover:bg-gray-50"
        )}
      >
        <div className="flex items-center gap-3">
          <Icon
            className={cn(
              "w-[18px] h-[18px] shrink-0",
              isActive ? "text-violet-600" : "text-gray-500"
            )}
          />
          <span className="truncate flex-1 text-left">{item.label}</span>
        </div>
        <ChevronDown
          className={cn(
            "w-4 h-4 shrink-0 transition-transform duration-200",
            isActive ? "text-violet-600" : "text-gray-400",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && item.subItems && (
        <div className="pl-9 pr-2 space-y-0.5 pt-0.5">
          {item.subItems
            .filter((subItem) => isNavItemVisible(role, permissions, subItem))
            .filter((subItem) => bonusesEnabled || !subItem.id.startsWith("bonus-"))
            .map((subItem) => {
            const badge =
              subItem.id === "notifications"
                ? notificationCount
                : subItem.id === "leave" && pendingLeaveCount > 0
                  ? pendingLeaveCount
                  : undefined;

            if (subItem.subItems?.length) {
              return <NestedNavItem key={subItem.id} item={subItem} role={role} permissions={permissions} pathname={pathname} activeId={activeId} onNavigate={onNavigate} />;
            }

            const isSubActive = activeId === subItem.id || isNavMatch(pathname, subItem);
            return (
              <Link
                key={subItem.id}
                href={subItem.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center justify-between px-3 py-1.5 text-[12.5px] rounded-md transition-colors",
                  isSubActive
                    ? "text-violet-700 font-medium bg-violet-50/50"
                    : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
                )}
              >
                <span className="truncate">{subItem.label}</span>
                {badge != null && badge > 0 && (
                  <span className="shrink-0 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold rounded-full bg-gray-100 text-gray-600">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NavSection({
  title,
  items,
  role,
  permissions,
  activeId,
  pathname,
  bonusesEnabled,
  notificationCount,
  pendingLeaveCount,
  pendingResignationCount,
  pendingDemoRequestCount,
  collapsed,
  onNavigate,
}: {
  title: string;
  items: NavItem[];
  role: Role;
  permissions?: string[];
  activeId: string | null;
  pathname: string;
  bonusesEnabled: boolean;
  notificationCount: number;
  pendingLeaveCount: number;
  pendingResignationCount: number;
  pendingDemoRequestCount: number;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const filtered = items.filter((item) => isNavItemVisible(role, permissions, item));
  if (filtered.length === 0) return null;

  return (
    <div className={cn("mb-5", collapsed && "mb-3")}>
      {!collapsed && (
        <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          {title}
        </p>
      )}
      <div className="space-y-0.5">
        
        {filtered.map((item) => {
          const isItemActive = activeId === item.id || Boolean(item.subItems?.some((s) => containsActiveId(s, activeId)));
          const badge =
            item.id === "notifications"
              ? notificationCount
              : item.id === "leave" && pendingLeaveCount > 0
                ? pendingLeaveCount
                : item.id === "resignation" && pendingResignationCount > 0
                  ? pendingResignationCount
                  : item.id === "platform-demo-requests" && pendingDemoRequestCount > 0
                    ? pendingDemoRequestCount
                    : undefined;

          if (item.subItems && item.subItems.length > 0) {
            return (
              <NavCollapsible
                key={item.id}
                item={item}
                isActive={isItemActive}
                collapsed={collapsed}
                activeId={activeId}
                pathname={pathname}
                role={role}
                permissions={permissions}
                bonusesEnabled={bonusesEnabled}
                notificationCount={notificationCount}
                pendingLeaveCount={pendingLeaveCount}
                onNavigate={onNavigate}
              />
            );
          }

          return (
            <NavLink
              key={item.id}
              item={item}
              isActive={activeId === item.id}
              badge={badge}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          );
        })}
</div>
    </div>
  );
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function Sidebar({
  role,
  permissions,
  userName,
  userEmail,
  avatarUrl,
  collapsed,
  mobileOpen = false,
  onCloseMobile,
  employeeId,
  companyName,
  companyLogo,
  bonusesEnabled = false,
}: {
  role: Role;
  permissions?: string[];
  userName: string;
  userEmail: string;
  avatarUrl?: string | null;
  collapsed?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  employeeId?: string | null;
  companyName?: string;
  companyLogo?: string | null;
  bonusesEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [failedLogoSrc, setFailedLogoSrc] = useState<string | null>(null);
  const { ref: navScrollRef, className: navScrollClassName } = useAutoHideScrollbar();
  const { summary } = useNavSummary();

  useEffect(() => {
    onCloseMobile?.();
  }, [pathname, onCloseMobile]);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMenuOpen(false);
  }

  const visibleItems = getAllNavItems(role, permissions);
  const activeId = getActiveNavId(pathname, visibleItems);
  const navSections = getNavSections(role, permissions);
  const settingsItem = getSettingsNavItem(role);
  const BrandIcon = brandIcon;
  const profileHref = employeeId ? `/employees/${employeeId}` : "/settings/profile";

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-50 h-screen bg-white border-r border-gray-100 flex flex-col overflow-hidden",
        "w-[260px] transition-transform duration-300 ease-in-out lg:transition-[width] lg:duration-200",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "lg:translate-x-0",
        collapsed ? "lg:w-[72px]" : "lg:w-[260px]"
      )}
    >
      <div className={cn("shrink-0", collapsed ? "px-3 pt-4 pb-3" : "px-5 pt-5 pb-4")}>
        <Link
          href="/dashboard"
          className={cn("flex items-center", collapsed ? "justify-center" : "gap-3")}
          onClick={onCloseMobile}
        >
          <div className="w-10 h-10 rounded-xl bg-white border border-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
            {companyLogo && failedLogoSrc !== companyLogo ? (
              <img
                src={companyLogo}
                alt={companyName ?? "Company"}
                className="w-full h-full object-contain p-1"
                onError={() => setFailedLogoSrc(companyLogo)}
                onLoad={(event) => {
                  const image = event.currentTarget;
                  if (
                    image.naturalWidth > 0 &&
                    (image.naturalWidth < 8 || image.naturalHeight < 8)
                  ) {
                    setFailedLogoSrc(companyLogo);
                  }
                }}
              />
            ) : (
              <BrandIcon className="w-5 h-5 text-violet-600" strokeWidth={2.5} />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-gray-900 leading-tight truncate">
                {companyName || "Smart HR"}
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">{roleWorkspaceLabel(role)}</p>
            </div>
          )}
        </Link>
      </div>

      <nav
        ref={navScrollRef}
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden overscroll-contain",
          collapsed ? "px-2" : "px-3",
          navScrollClassName
        )}
      >
        {navSections.map((section) => (
          <NavSection
            key={section.title}
            title={section.title}
            items={section.items}
            role={role}
            permissions={permissions}
            activeId={activeId}
            pathname={pathname}
            bonusesEnabled={bonusesEnabled}
            notificationCount={summary.notificationCount}
            pendingLeaveCount={summary.pendingLeaveCount}
            pendingResignationCount={summary.pendingResignationCount}
            pendingDemoRequestCount={summary.pendingDemoRequestCount}
            collapsed={collapsed}
            onNavigate={onCloseMobile}
          />
        ))}
      </nav>

      <div className={cn("shrink-0 pb-3", collapsed ? "px-2" : "px-3")}>
        {settingsItem && (
          <div className={cn("border-t border-gray-100 pt-3 mb-3", collapsed && "pt-2 mb-2")}>
            <NavLink
              item={settingsItem}
              isActive={activeId === settingsItem.id}
              collapsed={collapsed}
              onNavigate={onCloseMobile}
            />
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            title={userName}
            className={cn(
              "w-full flex items-center rounded-xl hover:bg-gray-50 transition-colors text-left",
              collapsed ? "justify-center p-2" : "gap-3 p-2.5"
            )}
          >
            <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center shrink-0 overflow-hidden text-xs font-semibold text-gray-600">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(userName)
              )}
            </div>
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-gray-900 truncate">{userName}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {companyName || "Smart HR"} · {roleLabel(role)}
                  </p>
                </div>
                <ChevronsUpDown
                  className={cn(
                    "w-4 h-4 text-gray-400 shrink-0 transition-colors",
                    menuOpen && "text-violet-600"
                  )}
                />
              </>
            )}
          </button>

          {menuOpen && (
            <div
              className={cn(
                "absolute bg-white border border-gray-100 rounded-xl shadow-lg overflow-hidden z-10",
                collapsed ? "left-full bottom-0 ml-2 w-44" : "bottom-full left-0 right-0 mb-1"
              )}
            >
              <Link
                href={profileHref}
                className="flex items-center gap-2.5 px-3 py-2.5 text-[13px] text-gray-600 hover:bg-gray-50"
                onClick={() => {
                  setMenuOpen(false);
                  onCloseMobile?.();
                }}
              >
                <UserRound className="w-4 h-4" />
                Profile
              </Link>
              <Link
                href="/settings"
                className="flex items-center gap-2.5 px-3 py-2.5 text-[13px] text-gray-600 hover:bg-gray-50"
                onClick={() => {
                  setMenuOpen(false);
                  onCloseMobile?.();
                }}
              >
                <Settings className="w-4 h-4" />
                Settings
              </Link>
              {canManageOrgContent(role) && (
                <Link
                  href="/help"
                  className="flex items-center gap-2.5 px-3 py-2.5 text-[13px] text-gray-600 hover:bg-gray-50"
                  onClick={() => {
                    setMenuOpen(false);
                    onCloseMobile?.();
                  }}
                >
                  <CircleHelp className="w-4 h-4" />
                  Help Center
                </Link>
              )}
              <form action="/api/auth/logout" method="POST">
                <button
                  type="submit"
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] text-red-600 hover:bg-red-50"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export { SIDEBAR_WIDTH, SIDEBAR_COLLAPSED_WIDTH };
