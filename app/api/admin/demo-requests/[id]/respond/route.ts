import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import { badRequest, forbidden, notFound, requireSession, unauthorized } from "@/lib/api-auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { renderDemoRequestReply, sendDemoRequestReply } from "@/lib/demo-request-email";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import { runDueDemoRequestReminders } from "@/lib/demo-request-reminders";
import { cancelCalendarEvent, createCalendarEventWithMeet, updateCalendarEvent } from "@/lib/google-calendar";

const respondSchema = z.object({
  message: z.string().trim().min(1).max(5000),
  scheduledAt: z.string().datetime({ offset: true }).refine((value) => new Date(value).getTime() > Date.now(), "Demo time must be in the future."),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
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
  const existing = await prisma.demoRequest.findUnique({ where: { id } });
  if (!existing) return notFound();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return badRequest("Please enter a response message.");
  }

  const parsed = respondSchema.safeParse(payload);
  if (!parsed.success) {
    return badRequest("Enter a response and choose a valid future demo date and time.");
  }

  const scheduledAt = new Date(parsed.data.scheduledAt);
  const meetingSummary = "Smart HR product demo";
  const meetingDescription = `Smart HR product demonstration for ${existing.email}. The meeting link will be emailed to the requester and Smart HR Super Admins shortly before the scheduled start, normally about one hour before.`;
  let meeting: { eventId: string; meetLink: string | null };
  try {
    meeting = existing.googleCalendarEventId
      ? await updateCalendarEvent(existing.googleCalendarEventId, {
          summary: meetingSummary,
          description: meetingDescription,
          start: scheduledAt,
          end: new Date(scheduledAt.getTime() + 60 * 60_000),
          attendeeEmails: [],
        })
      : await createCalendarEventWithMeet({
          summary: meetingSummary,
          description: meetingDescription,
          start: scheduledAt,
          end: new Date(scheduledAt.getTime() + 60 * 60_000),
          attendeeEmails: [],
          requireMeetLink: true,
        });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Calendar setup failed";
    console.error("[demo-request] Google Meet setup failed:", reason);
    return NextResponse.json(
      { error: reason === "GOOGLE_NOT_CONNECTED" ? "Connect Google Calendar in Integrations to create the demo meeting." : "Smart HR could not create the Google Meet link. Check the connected Google Calendar and try again." },
      { status: 503 }
    );
  }

  const meetingLink = meeting.meetLink ?? existing.meetingLink;
  if (!meetingLink) {
    await cancelCalendarEvent(meeting.eventId).catch(() => undefined);
    return NextResponse.json(
      { error: "Google Calendar did not return a Meet link. Please try again in a moment." },
      { status: 503 }
    );
  }

  try {
    await prisma.demoRequest.update({
      where: { id },
      data: { scheduledAt, meetingLink, googleCalendarEventId: meeting.eventId },
    });
  } catch (error) {
    if (!existing.googleCalendarEventId) await cancelCalendarEvent(meeting.eventId).catch(() => undefined);
    console.error("[demo-request] Could not save generated meeting:", error);
    return NextResponse.json({ error: "The meeting was created but could not be saved. Please retry." }, { status: 503 });
  }

  const replyInput = {
    email: existing.email,
    message: parsed.data.message,
    receivedAt: existing.createdAt,
    scheduledAt,
    meetingLink,
  };
  const sentEmail = renderDemoRequestReply(replyInput);
  const result = await sendDemoRequestReply(replyInput);

  if (!result.sent) {
    console.error("[demo-request] Response email failed:", result.error);
    return NextResponse.json(
      { error: "We couldn't send the response email right now. Please try again." },
      { status: 503 }
    );
  }

  const updated = await prisma.demoRequest.update({
    where: { id },
    data: {
      status: "RESPONDED",
      responseBody: parsed.data.message,
      sentEmailSubject: sentEmail.subject,
      sentEmailBody: sentEmail.text,
      respondedAt: new Date(),
      respondedBy: session.id,
      scheduledAt,
      meetingLink,
      reminderSentAt: null,
      reminderLockedAt: null,
    },
  });

  broadcastAppEvent("demo_request_updated", {
    id: updated.id,
    status: updated.status,
  });

  // Short-notice demos cannot wait for the next scheduled reminder pass.
  // The runner's claim lock keeps this from duplicating a reminder if the
  // cron/instrumentation check fires at the same moment.
  if (scheduledAt.getTime() <= Date.now() + 60 * 60 * 1000) {
    await runDueDemoRequestReminders().catch((error) => {
      console.error("[demo-request] Immediate reminder check failed:", error);
    });
  }

  return NextResponse.json({
    request: {
      id: updated.id,
      email: updated.email,
      status: updated.status,
      responseBody: updated.responseBody,
      respondedAt: updated.respondedAt?.toISOString() ?? null,
      respondedBy: updated.respondedBy,
      scheduledAt: updated.scheduledAt?.toISOString() ?? null,
      reminderSentAt: updated.reminderSentAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}
