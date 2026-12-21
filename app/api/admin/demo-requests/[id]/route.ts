import { NextResponse } from "next/server";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import { forbidden, notFound, requireSession, unauthorized } from "@/lib/api-auth";
import { hasPlatformPermission, platformAdminName } from "@/lib/platform-control";

type Params = { params: Promise<{ id: string }> };

/** Full detail for one request. SUPER_ADMIN only; includes the stored Meet link. */
export async function GET(_request: Request, { params }: Params) {
  const session = await requireSession();
  if (!session) return unauthorized();
  if (!hasPlatformPermission(session, "platform.demo_requests.respond")) return forbidden();

  if (!isDemoRequestModelReady()) {
    return NextResponse.json(
      { error: "The Request Portal is not ready yet. Run database migrations." },
      { status: 503 }
    );
  }

  const { id } = await params;
  const request = await prisma.demoRequest.findUnique({ where: { id } });
  if (!request) return notFound();
  const responder = request.respondedBy
    ? await prisma.user.findUnique({ where: { id: request.respondedBy }, select: { email: true, preferences: true } })
    : null;

  return NextResponse.json({
    request: {
      id: request.id,
      email: request.email,
      status: request.status,
      responseBody: request.responseBody,
      sentEmailSubject: request.sentEmailSubject,
      sentEmailBody: request.sentEmailBody,
      respondedAt: request.respondedAt?.toISOString() ?? null,
      respondedBy: request.respondedBy,
      respondedByName: responder ? platformAdminName(responder.preferences, responder.email) : null,
      scheduledAt: request.scheduledAt?.toISOString() ?? null,
      meetingLink: request.meetingLink,
      googleCalendarEventId: request.googleCalendarEventId,
      reminderSentAt: request.reminderSentAt?.toISOString() ?? null,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    },
  });
}
