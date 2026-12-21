import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { badRequest, forbidden, requireSession, unauthorized } from "@/lib/api-auth";
import { isPlatformOwner } from "@/lib/platform-control";
import {
  buildPlatformRoleWhere,
  getPlatformRbacSnapshot,
  isAssignablePlatformStaffRole,
} from "@/lib/platform-rbac";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!isPlatformOwner(session)) return forbidden();

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return badRequest("Invalid request body.");
  }

  const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
  const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const roleId = typeof body.roleId === "string" ? body.roleId.trim() : "";

  if (!firstName) return badRequest("First name is required.");
  if (!EMAIL_RE.test(email)) return badRequest("Enter a valid email address.");
  if (password.length < 8) {
    return badRequest("Password must be at least 8 characters long.");
  }
  if (!roleId) return badRequest("Select a limited platform staff role.");

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return badRequest("An account with this email already exists.");
  }

  const targetRole = await prisma.roleDefinition.findFirst({
        where: { ...buildPlatformRoleWhere(), id: roleId, isActive: true },
        select: { id: true, label: true, name: true, isActive: true, permissions: true },
      });
  if (!targetRole || !isAssignablePlatformStaffRole(targetRole)) {
    return badRequest("Select an active staff role without owner permissions.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const prefs: Record<string, unknown> = {
    firstName,
    lastName,
    ...(targetRole ? { platformRoleId: targetRole.id } : {}),
  };

  const created = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904218)::text`;
    const currentRole = await tx.roleDefinition.findFirst({
      where: { ...buildPlatformRoleWhere(), id: roleId, isActive: true },
    });
    if (!currentRole || !isAssignablePlatformStaffRole(currentRole)) return null;
    return tx.user.create({
      data: { email, passwordHash, role: "SUPER_ADMIN", companyId: null, isActive: true, preferences: JSON.stringify(prefs) },
      select: { id: true, email: true },
    });
  });
  if (!created) return badRequest("This role changed. Refresh and select it again.");

  await audit({
    actor: session,
    module: "platform-rbac",
    action: "CREATE",
    entityId: created.id,
    entityLabel: created.email,
    meta: {
      kind: "staff_provisioned",
      assignedRole: targetRole?.label ?? "Super Admin",
    },
  });

  revalidatePath("/admin/control/permissions");
  revalidatePath("/admin/control/staff");
  broadcastAppEvent("settings_updated", { source: "platform_rbac", userId: created.id });

  const snapshot = await getPlatformRbacSnapshot();
  return NextResponse.json({ userId: created.id, snapshot }, { status: 201 });
}
