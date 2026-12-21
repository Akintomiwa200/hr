import { NextResponse } from "next/server";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import { requireSession, forbidden } from "@/lib/api-auth";
import { hasPlatformPermission, platformAdminName } from "@/lib/platform-control";

export async function GET() {
  const session = await requireSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPlatformPermission(session, "platform.demo_requests.respond")) return forbidden();

  if (!isDemoRequestModelReady()) {
    return NextResponse.json(
      { error: "The Request Portal is not ready yet. Run database migrations." },
      { status: 503 }
    );
  }

  const requests = await prisma.demoRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const responderIds = [...new Set(requests.map((item) => item.respondedBy).filter((id): id is string => Boolean(id)))];
  const responders = responderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: responderIds } },
        select: { id: true, email: true, preferences: true },
      })
    : [];
  const responderById = new Map(responders.map((user) => [user.id, platformAdminName(user.preferences, user.email)]));

  return NextResponse.json({
    requests: requests.map((request) => ({
      id: request.id,
      email: request.email,
      status: request.status,
      responseBody: request.responseBody,
      respondedAt: request.respondedAt?.toISOString() ?? null,
      respondedBy: request.respondedBy,
      respondedByName: request.respondedBy ? responderById.get(request.respondedBy) ?? null : null,
      scheduledAt: request.scheduledAt?.toISOString() ?? null,
      reminderSentAt: request.reminderSentAt?.toISOString() ?? null,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    })),
  });
}
