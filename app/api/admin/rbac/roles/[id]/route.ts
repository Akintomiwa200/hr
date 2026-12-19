import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  requireSession,
  unauthorized,
} from "@/lib/api-auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import {
  buildPlatformRoleWhere,
  getPlatformRbacSnapshot,
  LOCKED_ROOT_PERMISSION_IDS,
  parseUserPreferences,
  ROOT_PLATFORM_ROLE_KEY,
  sanitizePlatformPermissions,
} from "@/lib/platform-rbac";
import { parseStoredPermissions, serializePermissions } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!hasPlatformPermission(session, "platform.rbac.manage")) return forbidden();

  const { id } = await params;
  const role = await prisma.roleDefinition.findFirst({
    where: { ...buildPlatformRoleWhere(), id },
  });
  if (!role) return notFound();

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return badRequest("Invalid request body.");
  }

  const isRoot = role.name === ROOT_PLATFORM_ROLE_KEY && !role.isCustom;

  const data: {
    label?: string;
    description?: string | null;
    permissions?: string | null;
    isActive?: boolean;
  } = {};

  if (typeof body.label === "string") {
    const label = body.label.trim();
    if (!label) return badRequest("Role label cannot be empty.");
    data.label = label;
  }
  if (typeof body.description === "string") {
    data.description = body.description.trim() || null;
  }
  if (typeof body.isActive === "boolean") {
    if (isRoot && !body.isActive) {
      return badRequest("The built-in Super Admin role cannot be deactivated.");
    }
    data.isActive = body.isActive;
  }

  let nextPermissions = parseStoredPermissions(role.permissions) ?? [];
  if (body.permissions !== undefined) {
    nextPermissions = sanitizePlatformPermissions(body.permissions);
    if (isRoot) {
      nextPermissions = Array.from(
        new Set([...LOCKED_ROOT_PERMISSION_IDS, ...nextPermissions])
      );
    }
    data.permissions = serializePermissions(nextPermissions);
  }

  // Prevent caller from locking themselves out of RBAC management.
  if (session.platformRoleId === role.id) {
    if (data.isActive === false) {
      return badRequest("You cannot deactivate the role currently assigned to you.");
    }
    if (
      body.permissions !== undefined &&
      !nextPermissions.includes("platform.rbac.manage") &&
      !isRoot
    ) {
      return badRequest(
        "Removing platform.rbac.manage from your own role would lock you out."
      );
    }
  }

  const prevPermissions = parseStoredPermissions(role.permissions) ?? [];
  const added = nextPermissions.filter((p) => !prevPermissions.includes(p));
  const removed = prevPermissions.filter((p) => !nextPermissions.includes(p));

  const updated = await prisma.roleDefinition.update({
    where: { id: role.id },
    data,
  });

  await audit({
    actor: session,
    module: "platform-rbac",
    action: "UPDATE",
    entityId: updated.id,
    entityLabel: updated.label,
    meta: {
      key: updated.name,
      isActive: updated.isActive,
      addedCount: body.permissions !== undefined ? added.length : undefined,
      removedCount: body.permissions !== undefined ? removed.length : undefined,
      added: body.permissions !== undefined && added.length > 0 ? added.slice(0, 12) : undefined,
      removed:
        body.permissions !== undefined && removed.length > 0 ? removed.slice(0, 12) : undefined,
    },
  });

  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", roleId: updated.id });

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json({ snapshot });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!hasPlatformPermission(session, "platform.rbac.manage")) return forbidden();

  const { id } = await params;
  const role = await prisma.roleDefinition.findFirst({
    where: { ...buildPlatformRoleWhere(), id },
  });
  if (!role) return notFound();

  if (!role.isCustom) {
    return badRequest("Built-in platform roles cannot be deleted.");
  }

  const body = await request.json().catch(() => ({}));
  const reassignToRoleId =
    typeof body?.reassignToRoleId === "string" ? body.reassignToRoleId.trim() : "";

  const staffRows = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    select: { id: true, preferences: true },
  });

  const assignedUsers = staffRows.filter((user) => {
    const prefs = parseUserPreferences(user.preferences);
    return prefs.platformRoleId === role.id;
  });

  if (assignedUsers.length > 0) {
    if (!reassignToRoleId || reassignToRoleId === role.id) {
      return badRequest(
        `This role is assigned to ${assignedUsers.length} account(s). Choose a replacement role before deleting.`
      );
    }

    const replacement = await prisma.roleDefinition.findFirst({
      where: { ...buildPlatformRoleWhere(), id: reassignToRoleId, isActive: true },
      select: { id: true },
    });
    if (!replacement) {
      return badRequest("Replacement platform role was not found or is inactive.");
    }

    await prisma.$transaction(
      assignedUsers.map((user) => {
        const prefs = parseUserPreferences(user.preferences);
        prefs.platformRoleId = replacement.id;
        return prisma.user.update({
          where: { id: user.id },
          data: { preferences: JSON.stringify(prefs) },
        });
      })
    );
  }

  await prisma.roleDefinition.delete({ where: { id: role.id } });

  await audit({
    actor: session,
    module: "platform-rbac",
    action: "DELETE",
    entityId: role.id,
    entityLabel: role.label,
    meta: {
      key: role.name,
      reassignedCount: assignedUsers.length,
      reassignToRoleId: reassignToRoleId || null,
    },
  });

  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", deletedRoleId: role.id });

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json({ snapshot });
}
