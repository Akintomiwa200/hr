import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  requireSession,
  unauthorized,
} from "@/lib/api-auth";
import { hasPlatformPermission, isPlatformOwner } from "@/lib/platform-control";
import {
  buildPlatformRoleWhere,
  isAssignablePlatformStaffRole,
  getPlatformRbacSnapshot,
  hasAllRootCapabilities,
  parsePlatformOverrides,
  parseUserPreferences,
  PLATFORM_CORE_PERMISSION_ID,
  PLATFORM_PERMISSION_SET,
  resolveEffectivePlatformPermissions,
  ALL_PLATFORM_PERMISSION_IDS,
} from "@/lib/platform-rbac";
import { parseStoredPermissions } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

type LifecycleAction = "activate" | "deactivate" | "archive" | "restore";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!isPlatformOwner(session) || !hasPlatformPermission(session, "platform.staff.manage")) return forbidden();
  const { id } = await params;
  if (id === session.id) return badRequest("You cannot delete your own account.");
  const snapshot = await getPlatformRbacSnapshot();
  const member = snapshot.staff.find((staff) => staff.id === id);
  if (!member) return notFound();
  if (member.isRootAccess || member.roleName === "super_admin") return badRequest("Platform owner accounts cannot be deleted through staff management.");
  const target = await prisma.user.findFirst({ where: { id, role: "SUPER_ADMIN", companyId: null }, select: { email: true } });
  if (!target) return notFound();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.supportTicket.updateMany({ where: { authorId: id }, data: { authorLabel: member.name } });
      await tx.supportMessage.updateMany({ where: { authorId: id }, data: { authorLabel: member.name, authorRole: "SUPER_ADMIN" } });
      await tx.user.delete({ where: { id, role: "SUPER_ADMIN", companyId: null } });
    });
  } catch (error) {
    console.error("Failed to permanently delete platform staff", error);
    return NextResponse.json({ error: "Related records prevented deletion. The account was left unchanged." }, { status: 409 });
  }
  await audit({ actor: session, module: "platform-rbac", action: "DELETE", entityId: id, entityLabel: target.email, meta: { permanent: true } });
  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", userId: id });
  return NextResponse.json({ ok: true });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!isPlatformOwner(session)) return forbidden();

  const { id } = await params;
  const target = await prisma.user.findFirst({
    where: { id, role: "SUPER_ADMIN", companyId: null },
    select: {
      id: true,
      email: true,
      isActive: true,
      archivedAt: true,
      preferences: true,
    },
  });
  if (!target) return notFound();

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return badRequest("Invalid request body.");
  }

  const currentSnapshot = await getPlatformRbacSnapshot();
  const targetDTO = currentSnapshot.staff.find((s) => s.id === target.id);
  if (!targetDTO || targetDTO.roleName === "super_admin" || targetDTO.isRootAccess) {
    return badRequest("Platform owner accounts cannot be changed through staff management.");
  }
  const activeRootAdmins = currentSnapshot.staff.filter(
    (s) => s.status === "ACTIVE" && s.isRootAccess
  );
  const isLastActiveRoot =
    Boolean(targetDTO?.isRootAccess && targetDTO.status === "ACTIVE") &&
    activeRootAdmins.length <= 1;

  // Handle lifecycle actions
  if (typeof body.action === "string") {
    if (!hasPlatformPermission(session, "platform.staff.manage")) {
      return forbidden();
    }
    const action = body.action as LifecycleAction;
    if (!["activate", "deactivate", "archive", "restore"].includes(action)) {
      return badRequest("Unknown account action.");
    }
    if ((action === "deactivate" || action === "archive") && target.id === session.id) {
      return badRequest("You cannot deactivate or archive your own account.");
    }
    if ((action === "deactivate" || action === "archive") && isLastActiveRoot) {
      return badRequest(
        "At least one active full-access Super Admin must remain enabled."
      );
    }

    const updateData =
      action === "deactivate"
        ? { isActive: false }
        : action === "archive"
          ? { isActive: false, archivedAt: new Date() }
          : { isActive: true, archivedAt: null };

    await prisma.user.update({ where: { id: target.id }, data: updateData });

    await audit({
      actor: session,
      module: "platform-rbac",
      action:
        action === "deactivate"
          ? "SUSPEND"
          : action === "archive"
            ? "ARCHIVE"
            : "REACTIVATE",
      entityId: target.id,
      entityLabel: target.email,
      meta: { action },
    });

    revalidatePath("/admin/control/permissions");
    revalidatePath("/admin/control/staff");
    broadcastAppEvent("settings_updated", { source: "platform_rbac", userId: target.id });

    const snapshot = await getPlatformRbacSnapshot();
    return NextResponse.json({ snapshot });
  }

  // Handle role assignment and/or per-user overrides
  if (!hasPlatformPermission(session, "platform.rbac.manage")) {
    return forbidden();
  }

  const prefs = parseUserPreferences(target.preferences);
  let nextRoleId = targetDTO?.roleId ?? null;
  let nextRoleLabel = targetDTO?.roleLabel ?? "Super Admin";
  let nextRolePerms = targetDTO
    ? currentSnapshot.roles.find((r) => r.id === targetDTO.roleId)?.permissions ??
      ALL_PLATFORM_PERMISSION_IDS
    : ALL_PLATFORM_PERMISSION_IDS;

  if (typeof body.roleId === "string" && body.roleId.trim()) {
    const requestedRole = await prisma.roleDefinition.findFirst({
      where: { ...buildPlatformRoleWhere(), id: body.roleId.trim() },
    });
    if (!requestedRole) {
      return badRequest("Selected platform role was not found.");
    }
    if (!requestedRole.isActive) {
      return badRequest("Cannot assign an inactive platform role.");
    }
    if (!isAssignablePlatformStaffRole(requestedRole)) {
      return badRequest("Staff cannot be assigned owner permissions.");
    }
    nextRoleId = requestedRole.id;
    nextRoleLabel = requestedRole.label;
    nextRolePerms =
      parseStoredPermissions(requestedRole.permissions) ?? ALL_PLATFORM_PERMISSION_IDS;
  }

  let nextOverrides = parsePlatformOverrides(prefs);
  if (body.overrides && typeof body.overrides === "object") {
    const raw = body.overrides as { allow?: unknown; deny?: unknown };
    const allow = Array.isArray(raw.allow)
      ? Array.from(
          new Set(
            raw.allow.filter(
              (p): p is string =>
                typeof p === "string" && PLATFORM_PERMISSION_SET.has(p)
            )
          )
        )
      : [];
    const denySet = new Set(
      Array.isArray(raw.deny)
        ? raw.deny.filter(
            (p): p is string =>
              typeof p === "string" &&
              PLATFORM_PERMISSION_SET.has(p) &&
              p !== PLATFORM_CORE_PERMISSION_ID
          )
        : []
    );
    nextOverrides = {
      allow: allow.filter((p) => !denySet.has(p)),
      deny: Array.from(denySet),
    };
  }

  const nextEffective = resolveEffectivePlatformPermissions(nextRolePerms, nextOverrides);
  if (nextEffective.includes("platform.staff.manage") || nextEffective.includes("platform.rbac.manage")) {
    return badRequest("Staff cannot be granted owner permissions.");
  }
  const stillRoot = hasAllRootCapabilities(nextEffective);

  if (isLastActiveRoot && !stillRoot) {
    return badRequest(
      "Cannot restrict the last active full-access Super Admin account."
    );
  }
  if (target.id === session.id && !nextEffective.includes("platform.rbac.manage")) {
    return badRequest("You cannot remove RBAC management access from your own account.");
  }

  prefs.platformRoleId = nextRoleId;
  if (nextOverrides.allow.length === 0 && nextOverrides.deny.length === 0) {
    delete prefs.platformOverrides;
  } else {
    prefs.platformOverrides = nextOverrides;
  }

  const profileData: { email?: string; passwordHash?: string } = {};
  if (body.firstName !== undefined) {
    if (typeof body.firstName !== "string" || !body.firstName.trim()) return badRequest("First name is required.");
    prefs.firstName = body.firstName.trim();
  }
  if (body.lastName !== undefined) {
    if (typeof body.lastName !== "string") return badRequest("Enter a valid last name.");
    prefs.lastName = body.lastName.trim();
  }
  if (body.email !== undefined) {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return badRequest("Enter a valid email address.");
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing && existing.id !== target.id) return badRequest("An account with this email already exists.");
    profileData.email = email;
  }
  if (typeof body.password === "string" && body.password) {
    if (body.password.length < 8) return badRequest("Password must be at least 8 characters long.");
    profileData.passwordHash = await bcrypt.hash(body.password, 12);
  }
  const updated = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904218)::text`;
    if (nextRoleId) {
      const role = await tx.roleDefinition.findFirst({ where: { ...buildPlatformRoleWhere(), id: nextRoleId, isActive: true } });
      if (!role || !isAssignablePlatformStaffRole(role)) return null;
    }
    return tx.user.update({ where: { id: target.id }, data: { ...profileData, preferences: JSON.stringify(prefs) } });
  });
  if (!updated) return badRequest("This role changed. Refresh and select it again.");

  await audit({
    actor: session,
    module: "platform-rbac",
    action: body.overrides !== undefined ? "SETTING" : "UPDATE",
    entityId: target.id,
    entityLabel: target.email,
    meta: {
      previousRole: targetDTO?.roleLabel ?? "Super Admin",
      newRole: nextRoleLabel,
      allowOverrides: nextOverrides.allow.length,
      denyOverrides: nextOverrides.deny.length,
      effectivePermissions: nextEffective.length,
    },
  });

  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", userId: target.id });

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json({ snapshot });
}
