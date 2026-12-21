import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { badRequest, forbidden, requireSession, unauthorized } from "@/lib/api-auth";
import { hasPlatformPermission, isPlatformOwner } from "@/lib/platform-control";
import {
  buildPlatformRoleWhere,
  getPlatformRbacSnapshot,
  sanitizePlatformPermissions,
  ROOT_PLATFORM_ROLE_KEY,
} from "@/lib/platform-rbac";
import { serializePermissions } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

export async function GET() {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!hasPlatformPermission(session, "platform.rbac.view")) return forbidden();

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json(snapshot);
}

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!isPlatformOwner(session)) return forbidden();

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return badRequest("Invalid request body.");
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const rawName =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : label;
  const name = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const description =
    typeof body.description === "string" ? body.description.trim() || null : null;

  if (!label || !name) {
    return badRequest("Role name and key are required.");
  }
  if (name.length > 48) {
    return badRequest("Role key must be 48 characters or fewer.");
  }
  if (name === ROOT_PLATFORM_ROLE_KEY) {
    return badRequest("The built-in super_admin key is reserved.");
  }

  const existing = await prisma.roleDefinition.findFirst({
    where: { ...buildPlatformRoleWhere(), name },
    select: { id: true },
  });
  if (existing) {
    return badRequest("A platform role with that key already exists.");
  }

  let initialPermissions: string[] = sanitizePlatformPermissions(body.permissions);

  if (typeof body.cloneFromRoleId === "string" && body.cloneFromRoleId.trim()) {
    const source = await prisma.roleDefinition.findFirst({
      where: { ...buildPlatformRoleWhere(), id: body.cloneFromRoleId.trim() },
      select: { permissions: true },
    });
    if (source?.permissions) {
      try {
        const parsed = JSON.parse(source.permissions);
        initialPermissions = sanitizePlatformPermissions(parsed);
      } catch {
        // Ignore invalid JSON and keep provided permissions.
      }
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904218)::text`;
    const duplicate = await tx.roleDefinition.findFirst({
      where: { ...buildPlatformRoleWhere(), name }, select: { id: true },
    });
    if (duplicate) return null;
    return tx.roleDefinition.create({
      data: {
        companyId: null, baseRole: "SUPER_ADMIN", name, label, description,
        permissions: serializePermissions(initialPermissions), isCustom: true, isActive: true,
      },
    });
  });
  if (!created) return badRequest("A platform role with that key already exists.");

  await audit({
    actor: session,
    module: "platform-rbac",
    action: "CREATE",
    entityId: created.id,
    entityLabel: created.label,
    meta: { key: created.name, permissionCount: initialPermissions.length },
  });

  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", roleId: created.id });

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json({ roleId: created.id, snapshot }, { status: 201 });
}
