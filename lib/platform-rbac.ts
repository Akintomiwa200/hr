import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseStoredPermissions, serializePermissions } from "@/lib/permissions";

function resolveAdminDisplayName(preferences: string | null, email: string): string {
  if (preferences) {
    try {
      const parsed = JSON.parse(preferences) as Record<string, unknown>;
      const name = [parsed.firstName, parsed.lastName]
        .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
        .join(" ")
        .trim();
      if (name) return name;
    } catch {
      // Ignore malformed JSON and fall back to the email local part.
    }
  }
  return email.split("@")[0];
}

export type PlatformPermissionRisk = "standard" | "elevated" | "critical";

export interface PlatformPermissionDef {
  id: string;
  label: string;
  description: string;
  groupId: string;
  /** Matching sidebar item ID from `superAdminNavSections` when applicable. */
  navId?: string;
  risk: PlatformPermissionRisk;
  /** Cannot be removed from the root `super_admin` role. */
  lockedOnRoot?: boolean;
}

export interface PlatformPermissionGroup {
  id: string;
  title: string;
  description: string;
  permissions: PlatformPermissionDef[];
}

export const PLATFORM_PERMISSION_GROUPS: PlatformPermissionGroup[] = [
  {
    id: "overview",
    title: "Platform Overview",
    description: "Top-level executive metrics, global activity streams, and audit trails.",
    permissions: [
      {
        id: "platform.overview.view",
        label: "View platform overview",
        description: "Access the Super Admin command center and live platform KPIs.",
        groupId: "overview",
        navId: "platform-overview",
        risk: "standard",
        lockedOnRoot: true,
      },
      {
        id: "platform.activity.view",
        label: "View global activity logs",
        description: "Inspect cross-company operational events and tenant logs.",
        groupId: "overview",
        navId: "platform-global-activity",
        risk: "standard",
      },
      {
        id: "platform.audit.view",
        label: "Inspect Super Admin audit trail",
        description: "View internal administrator actions, policy edits, and compliance logs.",
        groupId: "overview",
        navId: "platform-audit-trail",
        risk: "elevated",
      },
    ],
  },
  {
    id: "tenants",
    title: "Tenant & User Management",
    description: "Tenant lifecycle, impersonation, directory controls, staff roster, and RBAC.",
    permissions: [
      {
        id: "platform.companies.view",
        label: "View companies & tenants",
        description: "Browse tenant workspaces, plans, seat counts, and status.",
        groupId: "tenants",
        navId: "platform-companies",
        risk: "standard",
      },
      {
        id: "platform.companies.manage",
        label: "Manage & lock companies",
        description: "Create, update, lock, unlock, or suspend tenant organizations.",
        groupId: "tenants",
        navId: "platform-companies",
        risk: "critical",
      },
      {
        id: "platform.impersonation.view",
        label: "View impersonation logs",
        description: "Review history of platform admins entering tenant workspaces.",
        groupId: "tenants",
        navId: "platform-impersonation",
        risk: "elevated",
      },
      {
        id: "platform.impersonation.execute",
        label: "Enter tenant workspaces",
        description: "Switch session context into a customer company for troubleshooting.",
        groupId: "tenants",
        navId: "platform-impersonation",
        risk: "critical",
      },
      {
        id: "platform.users.view",
        label: "View tenant user directory",
        description: "Search and inspect user accounts across every customer tenant.",
        groupId: "tenants",
        navId: "platform-users",
        risk: "standard",
      },
      {
        id: "platform.users.manage",
        label: "Manage tenant user accounts",
        description: "Edit emails/roles, deactivate, archive, or restore tenant users.",
        groupId: "tenants",
        navId: "platform-users",
        risk: "critical",
      },
      {
        id: "platform.staff.view",
        label: "View platform staff roster",
        description: "See internal accounts holding platform-level control access.",
        groupId: "tenants",
        navId: "platform-staff",
        risk: "elevated",
      },
      {
        id: "platform.staff.manage",
        label: "Provision & manage platform staff",
        description: "Create new internal admin accounts and control their active status.",
        groupId: "tenants",
        navId: "platform-staff",
        risk: "critical",
        lockedOnRoot: true,
      },
      {
        id: "platform.rbac.view",
        label: "View RBAC & permissions",
        description: "Inspect platform role definitions, matrices, and effective access.",
        groupId: "tenants",
        navId: "platform-rbac",
        risk: "elevated",
      },
      {
        id: "platform.rbac.manage",
        label: "Manage RBAC & permissions",
        description: "Create/edit roles, assign staff roles, and configure overrides.",
        groupId: "tenants",
        navId: "platform-rbac",
        risk: "critical",
        lockedOnRoot: true,
      },
    ],
  },
  {
    id: "commercials",
    title: "Commercials & Revenue",
    description: "Subscriptions, plan usage, billing ledger, credits, and collections.",
    permissions: [
      {
        id: "platform.billing.view",
        label: "View billing & plans",
        description: "Inspect tenant subscriptions, renewal dates, and plan tiers.",
        groupId: "commercials",
        navId: "platform-billing",
        risk: "standard",
      },
      {
        id: "platform.billing.manage",
        label: "Manage billing & subscriptions",
        description: "Adjust plans, billing cycles, renewal statuses, and payment links.",
        groupId: "commercials",
        navId: "platform-billing",
        risk: "critical",
      },
      {
        id: "platform.usage.view",
        label: "View usage & metered billing",
        description: "Track seat utilisation and over-limit accounts across tenants.",
        groupId: "commercials",
        navId: "platform-usage",
        risk: "standard",
      },
      {
        id: "platform.ledger.view",
        label: "View invoices & transactions",
        description: "Inspect platform-wide billing ledger and settlement records.",
        groupId: "commercials",
        navId: "platform-ledger",
        risk: "elevated",
      },
      {
        id: "platform.credits.manage",
        label: "Manage coupons & credits",
        description: "Issue promotional credits, discounts, and billing adjustments.",
        groupId: "commercials",
        navId: "platform-credits",
        risk: "elevated",
      },
      {
        id: "platform.dunning.manage",
        label: "Manage dunning & collections",
        description: "Monitor past-due tenants and run overdue payment recovery.",
        groupId: "commercials",
        navId: "platform-dunning",
        risk: "elevated",
      },
    ],
  },
  {
    id: "operations",
    title: "System Operations & Config",
    description: "Global platform settings, integrations gateway, feature flags, and seeders.",
    permissions: [
      {
        id: "platform.settings.manage",
        label: "Manage global core settings",
        description: "Configure platform currency, defaults, and system-wide preferences.",
        groupId: "operations",
        navId: "platform-settings",
        risk: "critical",
      },
      {
        id: "platform.integrations.manage",
        label: "Manage API & integrations gateway",
        description: "Inspect webhooks, external connectors, and integration sync logs.",
        groupId: "operations",
        navId: "platform-integrations",
        risk: "elevated",
      },
      {
        id: "platform.flags.manage",
        label: "Manage feature flags & canaries",
        description: "Control rollout gates and staged capabilities across tenants.",
        groupId: "operations",
        navId: "platform-flags",
        risk: "elevated",
      },
      {
        id: "platform.templates.manage",
        label: "Manage seeders & templates",
        description: "Oversee platform starter templates and provisioning blueprints.",
        groupId: "operations",
        navId: "platform-templates",
        risk: "standard",
      },
    ],
  },
  {
    id: "support",
    title: "Support & Communications",
    description: "Customer support desk, demo requests, broadcasts, CRM notes, and delivery logs.",
    permissions: [
      {
        id: "platform.support.manage",
        label: "Manage support desk tickets",
        description: "View, reply to, assign, and resolve tenant support tickets.",
        groupId: "support",
        navId: "platform-support",
        risk: "standard",
      },
      {
        id: "platform.demo_requests.respond",
        label: "Manage demo request portal",
        description: "Review inbound demo requests, schedule calls, and send replies.",
        groupId: "support",
        navId: "platform-demo-requests",
        risk: "standard",
      },
      {
        id: "platform.broadcasts.send",
        label: "Publish system broadcasts",
        description: "Send platform-wide announcements and alerts to every tenant.",
        groupId: "support",
        navId: "platform-broadcasts",
        risk: "elevated",
      },
      {
        id: "platform.crm.manage",
        label: "Manage CRM & account notes",
        description: "Track account health notes and customer success records.",
        groupId: "support",
        navId: "platform-crm",
        risk: "standard",
      },
      {
        id: "platform.delivery.view",
        label: "View email & delivery logs",
        description: "Inspect outbound email and notification delivery statuses.",
        groupId: "support",
        navId: "platform-notifications",
        risk: "standard",
      },
      {
        id: "platform.notes.use",
        label: "Use internal notes",
        description: "Create and organize personal/internal workspace notes.",
        groupId: "support",
        navId: "platform-notes",
        risk: "standard",
      },
    ],
  },
  {
    id: "infrastructure",
    title: "Infrastructure & Security",
    description: "Uptime health, database capacity, backups, security posture, and privacy.",
    permissions: [
      {
        id: "platform.health.view",
        label: "View system health & uptime",
        description: "Monitor service health checks, latency, and runtime diagnostics.",
        groupId: "infrastructure",
        navId: "platform-health",
        risk: "standard",
      },
      {
        id: "platform.database.view",
        label: "View database & capacity",
        description: "Inspect table row counts, tenant footprint, and storage metrics.",
        groupId: "infrastructure",
        navId: "platform-database",
        risk: "elevated",
      },
      {
        id: "platform.backups.manage",
        label: "Manage backups & recovery",
        description: "Review backup schedules, snapshots, and disaster recovery checks.",
        groupId: "infrastructure",
        navId: "platform-backups",
        risk: "critical",
      },
      {
        id: "platform.security.manage",
        label: "Manage security & IP access",
        description: "Review authentication posture, IP controls, and security alerts.",
        groupId: "infrastructure",
        navId: "platform-security",
        risk: "critical",
      },
      {
        id: "platform.privacy.manage",
        label: "Manage compliance & privacy",
        description: "Oversee retention policies, exports, and data privacy requests.",
        groupId: "infrastructure",
        navId: "platform-privacy",
        risk: "elevated",
      },
    ],
  },
];

export const ALL_PLATFORM_PERMISSIONS: PlatformPermissionDef[] =
  PLATFORM_PERMISSION_GROUPS.flatMap((group) => group.permissions);

export const ALL_PLATFORM_PERMISSION_IDS: string[] = ALL_PLATFORM_PERMISSIONS.map(
  (p) => p.id
);

export const PLATFORM_PERMISSION_SET = new Set<string>(ALL_PLATFORM_PERMISSION_IDS);

export const LOCKED_ROOT_PERMISSION_IDS: string[] = ALL_PLATFORM_PERMISSIONS.filter(
  (p) => p.lockedOnRoot
).map((p) => p.id);

export const PLATFORM_CORE_PERMISSION_ID = "platform.overview.view";
export const ROOT_PLATFORM_ROLE_KEY = "super_admin";

/** Staff accounts may use operational roles, while ownership stays separate. */
export function isAssignablePlatformStaffRole(role: {
  name: string;
  isActive: boolean;
  permissions: string | null;
}) {
  const permissions = parseStoredPermissions(role.permissions);
  return role.isActive && role.name !== ROOT_PLATFORM_ROLE_KEY && Array.isArray(permissions) &&
    !permissions.includes("platform.staff.manage") && !permissions.includes("platform.rbac.manage") &&
    !hasAllRootCapabilities(permissions);
}

export interface PlatformRoleSeed {
  name: string;
  label: string;
  description: string;
  permissions: string[];
}

export const DEFAULT_PLATFORM_ROLES: PlatformRoleSeed[] = [
  {
    name: ROOT_PLATFORM_ROLE_KEY,
    label: "Super Admin",
    description:
      "Unrestricted platform ownership across every tenant, billing control, security policy, and RBAC setting.",
    permissions: ALL_PLATFORM_PERMISSION_IDS,
  },
  {
    name: "platform_ops",
    label: "Platform Operations",
    description:
      "Day-to-day tenant operations, system health, integrations, feature rollouts, and user administration.",
    permissions: [
      "platform.overview.view",
      "platform.activity.view",
      "platform.companies.view",
      "platform.companies.manage",
      "platform.users.view",
      "platform.users.manage",
      "platform.integrations.manage",
      "platform.flags.manage",
      "platform.templates.manage",
      "platform.delivery.view",
      "platform.health.view",
      "platform.database.view",
      "platform.backups.manage",
      "platform.notes.use",
    ],
  },
  {
    name: "billing_admin",
    label: "Billing & Revenue",
    description:
      "Manages subscription plans, seat usage, invoices, credits, dunning, and renewal follow-ups.",
    permissions: [
      "platform.overview.view",
      "platform.activity.view",
      "platform.companies.view",
      "platform.billing.view",
      "platform.billing.manage",
      "platform.usage.view",
      "platform.ledger.view",
      "platform.credits.manage",
      "platform.dunning.manage",
      "platform.notes.use",
    ],
  },
  {
    name: "support_lead",
    label: "Support & Success",
    description:
      "Handles inbound demo requests, support tickets, tenant broadcasts, account notes, and delivery checks.",
    permissions: [
      "platform.overview.view",
      "platform.activity.view",
      "platform.companies.view",
      "platform.users.view",
      "platform.support.manage",
      "platform.demo_requests.respond",
      "platform.broadcasts.send",
      "platform.crm.manage",
      "platform.delivery.view",
      "platform.notes.use",
    ],
  },
  {
    name: "security_auditor",
    label: "Security & Compliance",
    description:
      "Audits activity logs, impersonation history, RBAC posture, database capacity, backups, and privacy.",
    permissions: [
      "platform.overview.view",
      "platform.activity.view",
      "platform.audit.view",
      "platform.companies.view",
      "platform.impersonation.view",
      "platform.staff.view",
      "platform.rbac.view",
      "platform.health.view",
      "platform.database.view",
      "platform.security.manage",
      "platform.privacy.manage",
      "platform.delivery.view",
    ],
  },
  {
    name: "executive_observer",
    label: "Executive Observer",
    description:
      "Read-only executive visibility across overview metrics, tenant usage, billing summaries, and uptime.",
    permissions: [
      "platform.overview.view",
      "platform.activity.view",
      "platform.companies.view",
      "platform.users.view",
      "platform.billing.view",
      "platform.usage.view",
      "platform.health.view",
      "platform.notes.use",
    ],
  },
];

export interface PlatformOverrides {
  allow: string[];
  deny: string[];
}

export interface PlatformRoleDTO {
  id: string;
  name: string;
  label: string;
  description: string | null;
  permissions: string[];
  isCustom: boolean;
  isActive: boolean;
  isSystemRoot: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformStaffMemberDTO {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  roleId: string | null;
  roleName: string;
  roleLabel: string;
  isRootAccess: boolean;
  overrides: PlatformOverrides;
  effectivePermissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformRbacAuditDTO {
  id: string;
  actorName: string;
  actorRole: string | null;
  action: string;
  entityId: string | null;
  entityLabel: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface PlatformRbacSnapshot {
  syncedAt: string;
  stats: {
    totalRoles: number;
    customRoles: number;
    staffCount: number;
    activeStaffCount: number;
    totalPermissions: number;
    overrideCount: number;
    rootAdminCount: number;
  };
  groups: PlatformPermissionGroup[];
  roles: PlatformRoleDTO[];
  staff: PlatformStaffMemberDTO[];
  auditLogs: PlatformRbacAuditDTO[];
}

export function sanitizePlatformPermissions(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const valid = input.filter(
    (id): id is string => typeof id === "string" && PLATFORM_PERMISSION_SET.has(id)
  );
  return Array.from(new Set([PLATFORM_CORE_PERMISSION_ID, ...valid]));
}

export function parseUserPreferences(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function parsePlatformOverrides(
  prefs: Record<string, unknown>
): PlatformOverrides {
  const raw = prefs.platformOverrides;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { allow: [], deny: [] };
  }
  const obj = raw as Record<string, unknown>;
  const allow = Array.isArray(obj.allow)
    ? Array.from(
        new Set(
          obj.allow.filter(
            (id): id is string =>
              typeof id === "string" && PLATFORM_PERMISSION_SET.has(id)
          )
        )
      )
    : [];
  const denySet = new Set(
    Array.isArray(obj.deny)
      ? obj.deny.filter(
          (id): id is string =>
            typeof id === "string" &&
            PLATFORM_PERMISSION_SET.has(id) &&
            id !== PLATFORM_CORE_PERMISSION_ID
        )
      : []
  );
  // If a permission is in both, explicit deny wins for safety.
  return {
    allow: allow.filter((id) => !denySet.has(id)),
    deny: Array.from(denySet),
  };
}

export function resolveEffectivePlatformPermissions(
  rolePermissions: string[],
  overrides: PlatformOverrides
): string[] {
  const granted = new Set<string>([PLATFORM_CORE_PERMISSION_ID, ...rolePermissions]);
  for (const id of overrides.allow) granted.add(id);
  for (const id of overrides.deny) {
    if (id !== PLATFORM_CORE_PERMISSION_ID) granted.delete(id);
  }
  return ALL_PLATFORM_PERMISSION_IDS.filter((id) => granted.has(id));
}

export function hasAllRootCapabilities(effectivePermissions: string[]): boolean {
  const set = new Set(effectivePermissions);
  return LOCKED_ROOT_PERMISSION_IDS.every((id) => set.has(id));
}

export function mapPlatformPermissionsToNavIds(permissionIds: string[]): string[] {
  const granted = new Set(permissionIds);
  const navIds = new Set<string>();
  for (const perm of ALL_PLATFORM_PERMISSIONS) {
    if (perm.navId && granted.has(perm.id)) {
      navIds.add(perm.navId);
    }
  }
  return Array.from(navIds);
}

function rolePermissionSignature(value: string | null) {
  const parsed = parseStoredPermissions(value);
  return parsed ? JSON.stringify([...parsed].sort()) : JSON.stringify({ raw: value });
}

/**
 * Repair equivalent platform rows created before the platform-only unique index
 * existed. Keep differing definitions intact so access is never silently changed.
 */
async function reconcileDuplicatePlatformRoles() {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904218)::text`;
    await tx.$queryRaw`SELECT id FROM "RoleDefinition" WHERE "companyId" IS NULL AND "baseRole" = 'SUPER_ADMIN' FOR UPDATE`;
    const rows = await tx.roleDefinition.findMany({
      where: { companyId: null, baseRole: "SUPER_ADMIN" },
      orderBy: [{ isCustom: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    const users = await tx.user.findMany({
      where: { role: "SUPER_ADMIN", companyId: null, preferences: { not: null } },
      select: { id: true, preferences: true },
    });
    const kept: typeof rows = [];
    for (const row of rows) {
      const canonical = kept.find(role =>
        role.name === row.name && role.label === row.label &&
        role.isCustom === row.isCustom && role.isActive === row.isActive &&
        rolePermissionSignature(role.permissions) === rolePermissionSignature(row.permissions)
      );
      if (!canonical) { kept.push(row); continue; }

      for (const user of users) {
        const prefs = parseUserPreferences(user.preferences);
        if (prefs.platformRoleId !== row.id) continue;
        prefs.platformRoleId = canonical.id;
        await tx.user.update({ where: { id: user.id }, data: { preferences: JSON.stringify(prefs) } });
        user.preferences = JSON.stringify(prefs);
      }
      await tx.employee.updateMany({ where: { roleId: row.id }, data: { roleId: canonical.id } });
      await tx.roleDefinition.delete({ where: { id: row.id } });
      await tx.auditLog.create({ data: {
        actorName: "Platform role maintenance", action: "UPDATE", module: "platform-rbac",
        entityId: canonical.id, entityLabel: canonical.label,
        meta: { source: "duplicate_role_repair", mergedRoleId: row.id },
      } });
    }
  }, { timeout: 30000 });
}

/**
 * Ensures built-in platform role definitions exist inside `RoleDefinition`
 * (`companyId: null, baseRole: "SUPER_ADMIN"`). Idempotent and safe to call
 * on every load.
 */
export async function ensureDefaultPlatformRoles() {
  const existing = await prisma.roleDefinition.findMany({
    where: { companyId: null, baseRole: "SUPER_ADMIN" },
    select: { id: true, name: true },
  });
  const existingNames = new Set(existing.map((r) => r.name));

  const missing = DEFAULT_PLATFORM_ROLES.filter((seed) => !existingNames.has(seed.name));
  if (existingNames.size !== existing.length) await reconcileDuplicatePlatformRoles();
  if (!missing.length) return;
  await prisma.$transaction(async (tx) => {
    // Platform roles have no company ID. Serialize seeders across app instances.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904218)::text`;
    const rows = await tx.roleDefinition.findMany({
      where: { companyId: null, baseRole: "SUPER_ADMIN" }, select: { name: true },
    });
    const names = new Set(rows.map(row => row.name));
    for (const seed of DEFAULT_PLATFORM_ROLES.filter(role => !names.has(role.name))) {
        await tx.roleDefinition.create({
          data: {
            companyId: null,
            baseRole: "SUPER_ADMIN",
            name: seed.name,
            label: seed.label,
            description: seed.description,
            permissions: serializePermissions(seed.permissions),
            isCustom: false,
            isActive: true,
          },
        });
    }
  });
}

export async function listPlatformRoleRows() {
  await ensureDefaultPlatformRoles();
  return prisma.roleDefinition.findMany({
    where: { companyId: null, baseRole: "SUPER_ADMIN" },
    orderBy: [{ isCustom: "asc" }, { createdAt: "asc" }],
  });
}

/**
 * Resolves a single `SUPER_ADMIN` user's effective platform role and permissions
 * directly from the database (used by `getSession()` on live requests).
 */
export async function resolveSessionPlatformAccess(preferencesRaw: string | null | undefined) {
  const prefs = parseUserPreferences(preferencesRaw);
  const roleId =
    typeof prefs.platformRoleId === "string" && prefs.platformRoleId.trim()
      ? prefs.platformRoleId.trim()
      : null;
  const overrides = parsePlatformOverrides(prefs);

  // Fast path: untouched root admins with no role restriction or deny overrides.
  if (!roleId && overrides.allow.length === 0 && overrides.deny.length === 0) {
    return {
      platformRoleId: null,
      platformRoleKey: ROOT_PLATFORM_ROLE_KEY,
      platformRoleLabel: "Super Admin",
      platformPermissions: ALL_PLATFORM_PERMISSION_IDS,
      isRestricted: false,
      navPermissions: undefined as string[] | undefined,
    };
  }

  let roleRow: {
    id: string;
    name: string;
    label: string;
    permissions: string | null;
    isActive: boolean;
  } | null = null;

  if (roleId) {
    roleRow = await prisma.roleDefinition.findFirst({
      where: {
        id: roleId,
        companyId: null,
        baseRole: "SUPER_ADMIN",
      },
      select: { id: true, name: true, label: true, permissions: true, isActive: true },
    });
  }

  const basePermissions =
    roleRow && roleRow.isActive
      ? roleRow.name === ROOT_PLATFORM_ROLE_KEY
        ? Array.from(new Set([...LOCKED_ROOT_PERMISSION_IDS, ...(parseStoredPermissions(roleRow.permissions) ?? ALL_PLATFORM_PERMISSION_IDS)]))
        : parseStoredPermissions(roleRow.permissions) ?? [PLATFORM_CORE_PERMISSION_ID]
      : roleId
        ? [PLATFORM_CORE_PERMISSION_ID]
        : ALL_PLATFORM_PERMISSION_IDS;

  const effective = resolveEffectivePlatformPermissions(basePermissions, overrides);
  const isFullSet =
    effective.length === ALL_PLATFORM_PERMISSION_IDS.length &&
    overrides.deny.length === 0;

  return {
    platformRoleId: roleRow?.id ?? null,
    platformRoleKey: roleRow?.name ?? (roleId ? "unassigned" : ROOT_PLATFORM_ROLE_KEY),
    platformRoleLabel: roleRow?.label ?? (roleId ? "Unassigned" : "Super Admin"),
    platformPermissions: effective,
    isRestricted: !isFullSet,
    navPermissions: isFullSet ? undefined : mapPlatformPermissionsToNavIds(effective),
  };
}

export async function getPlatformRbacSnapshot(): Promise<PlatformRbacSnapshot> {
  const roleRows = await listPlatformRoleRows();
  const [staffRows, auditRows] = await Promise.all([
    prisma.user.findMany({
      where: { role: "SUPER_ADMIN", companyId: null },
      select: {
        id: true,
        email: true,
        isActive: true,
        archivedAt: true,
        preferences: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.auditLog
      .findMany({
        where: { module: "platform-rbac" },
        select: {
          id: true,
          actorName: true,
          actorRole: true,
          action: true,
          entityId: true,
          entityLabel: true,
          meta: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      })
      .catch(() => []),
  ]);

  const roleById = new Map(roleRows.map((row) => [row.id, row]));
  const rootRole =
    roleRows.find((row) => row.name === ROOT_PLATFORM_ROLE_KEY) ?? null;
  const memberCounts = new Map<string, number>();

  const staff: PlatformStaffMemberDTO[] = staffRows.map((member) => {
    const prefs = parseUserPreferences(member.preferences);
    const assignedRoleId = typeof prefs.platformRoleId === "string" && prefs.platformRoleId
      ? roleById.has(prefs.platformRoleId) ? prefs.platformRoleId : null
      : rootRole?.id ?? null;

    if (assignedRoleId) {
      memberCounts.set(assignedRoleId, (memberCounts.get(assignedRoleId) ?? 0) + 1);
    }

    const assignedRole = assignedRoleId ? roleById.get(assignedRoleId) ?? null : null;
    const overrides = parsePlatformOverrides(prefs);
    const rolePerms = assignedRole
      ? assignedRole.isActive
        ? assignedRole.name === ROOT_PLATFORM_ROLE_KEY
          ? Array.from(new Set([...LOCKED_ROOT_PERMISSION_IDS, ...(parseStoredPermissions(assignedRole.permissions) ?? ALL_PLATFORM_PERMISSION_IDS)]))
          : parseStoredPermissions(assignedRole.permissions) ?? [PLATFORM_CORE_PERMISSION_ID]
        : [PLATFORM_CORE_PERMISSION_ID]
      : typeof prefs.platformRoleId === "string" && prefs.platformRoleId
        ? [PLATFORM_CORE_PERMISSION_ID]
        : ALL_PLATFORM_PERMISSION_IDS;

    const effectivePermissions = resolveEffectivePlatformPermissions(rolePerms, overrides);
    const status: PlatformStaffMemberDTO["status"] = member.archivedAt
      ? "ARCHIVED"
      : member.isActive
        ? "ACTIVE"
        : "INACTIVE";

    return {
      id: member.id,
      name: resolveAdminDisplayName(member.preferences, member.email),
      email: member.email,
      avatar: typeof prefs.avatar === "string" ? prefs.avatar : null,
      status,
      roleId: assignedRole?.id ?? null,
      roleName: assignedRole?.name ?? "unassigned",
      roleLabel: assignedRole?.label ?? "Unassigned",
      isRootAccess: hasAllRootCapabilities(effectivePermissions),
      overrides,
      effectivePermissions,
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
    };
  });

  const roles: PlatformRoleDTO[] = roleRows.map((row) => {
    const parsed = parseStoredPermissions(row.permissions);
    const permissions =
      row.name === ROOT_PLATFORM_ROLE_KEY
        ? Array.from(
            new Set([
              ...LOCKED_ROOT_PERMISSION_IDS,
              ...(parsed ?? ALL_PLATFORM_PERMISSION_IDS).filter((id) =>
                PLATFORM_PERMISSION_SET.has(id)
              ),
            ])
          )
        : (parsed ?? []).filter((id) => PLATFORM_PERMISSION_SET.has(id));

    return {
      id: row.id,
      name: row.name,
      label: row.label,
      description: row.description,
      permissions,
      isCustom: row.isCustom,
      isActive: row.isActive,
      isSystemRoot: row.name === ROOT_PLATFORM_ROLE_KEY && !row.isCustom,
      memberCount: memberCounts.get(row.id) ?? 0,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const activeStaff = staff.filter((m) => m.status === "ACTIVE");
  const overrideCount = staff.filter(
    (m) => m.overrides.allow.length > 0 || m.overrides.deny.length > 0
  ).length;
  const rootAdminCount = activeStaff.filter((m) => m.isRootAccess).length;

  const auditLogs: PlatformRbacAuditDTO[] = auditRows.map((row) => ({
    id: row.id,
    actorName: row.actorName,
    actorRole: row.actorRole,
    action: row.action,
    entityId: row.entityId,
    entityLabel: row.entityLabel,
    meta:
      row.meta && typeof row.meta === "object" && !Array.isArray(row.meta)
        ? (row.meta as Record<string, unknown>)
        : null,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    syncedAt: new Date().toISOString(),
    stats: {
      totalRoles: roles.length,
      customRoles: roles.filter((r) => r.isCustom).length,
      staffCount: staff.length,
      activeStaffCount: activeStaff.length,
      totalPermissions: ALL_PLATFORM_PERMISSION_IDS.length,
      overrideCount,
      rootAdminCount,
    },
    groups: PLATFORM_PERMISSION_GROUPS,
    roles,
    staff,
    auditLogs,
  };
}

export function buildPlatformRoleWhere(): Prisma.RoleDefinitionWhereInput {
  return { companyId: null, baseRole: "SUPER_ADMIN" };
}
