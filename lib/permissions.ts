import type { Role } from "@prisma/client";

/**
 * Navigation modules every signed-in user needs regardless of role. Keeping
 * these out of the configurable privilege list avoids locking someone out of
 * their own dashboard, notifications, profile/settings, or company updates.
 */
export const ALWAYS_ALLOWED_NAV_IDS = [
  "dashboard",
  "notifications",
  "settings",
  "department-updates",
] as const;

const ALWAYS_ALLOWED = new Set<string>(ALWAYS_ALLOWED_NAV_IDS);

export type PermissionCarrier = {
  role: Role;
  /** Custom-role grants. Undefined means "use the base role's defaults". */
  permissions?: string[] | null;
};

/** Parse the JSON array stored on `RoleDefinition.permissions`. */
export function parseStoredPermissions(
  value: string | null | undefined
): string[] | null {
  if (value == null) return null;

  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    const ids = parsed.filter((entry): entry is string => typeof entry === "string");
    return Array.from(new Set(ids));
  } catch {
    return null;
  }
}

/** Store the granted ids as JSON; `null` means "inherit the base role". */
export function serializePermissions(
  permissions: string[] | null | undefined
): string | null {
  if (permissions == null) return null;
  return JSON.stringify(Array.from(new Set(permissions.filter(Boolean))));
}

/** Ensure the few mandatory modules can never be removed from a custom role. */
export function withAlwaysAllowedPermissions(permissions: string[]): string[] {
  return Array.from(new Set([...ALWAYS_ALLOWED_NAV_IDS, ...permissions]));
}

export function isAlwaysAllowedNavId(id: string): boolean {
  return ALWAYS_ALLOWED.has(id);
}

/** True when this session carries an explicit custom-role privilege list. */
export function hasCustomPermissions(
  session: Pick<PermissionCarrier, "permissions">
): boolean {
  return Array.isArray(session.permissions);
}

/**
 * Decide whether a sidebar item/page is allowed.
 *
 * - Normal roles fall back to the usual role list.
 * - Custom roles with an explicit list are authoritative, so granting a
 *   module also works for a role whose base role normally cannot open it.
 */
export function canAccessNavItem(
  session: PermissionCarrier,
  itemId: string,
  roleAllowed: boolean
): boolean {
  if (Array.isArray(session.permissions)) {
    return session.permissions.includes(itemId);
  }
  return roleAllowed;
}

/** Same as above, but accepts an arbitrary list of acceptable item ids. */
export function canAccessAnyNavItem(
  session: PermissionCarrier,
  itemIds: string[],
  roleAllowed: boolean
): boolean {
  if (Array.isArray(session.permissions)) {
    return itemIds.some((id) => session.permissions?.includes(id));
  }
  return roleAllowed;
}
