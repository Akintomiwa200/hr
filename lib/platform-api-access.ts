import type { SessionUser } from "@/lib/auth";

export function isRestrictedPlatformStaff(session: Pick<SessionUser, "role" | "platformRoleKey" | "platformPermissions">) {
  return session.role === "SUPER_ADMIN" && !(session.platformRoleKey === "super_admin" &&
    session.platformPermissions?.includes("platform.staff.manage") &&
    session.platformPermissions?.includes("platform.rbac.manage"));
}

/** Platform staff use the platform console and explicitly granted shared tools. */
export function canUsePlatformApi(path: string, permissions: string[] | undefined) {
  if (!path.startsWith("/api/")) return true;
  if (/^\/api\/(admin|auth|events|notifications)(\/|$)/.test(path)) return true;
  if (/^\/api\/support(\/|$)/.test(path)) return Boolean(permissions?.includes("platform.support.manage"));
  if (/^\/api\/notes(\/|$)/.test(path)) return Boolean(permissions?.includes("platform.notes.use"));
  if (path === "/api/settings/profile") return true;
  return false;
}
