import { prisma } from "@/lib/prisma";
import { sendDemoMeetingReminder } from "@/lib/demo-request-email";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

const REMINDER_LEAD_MS = 60 * 60 * 1000;
/** Allows a late scheduler run to still deliver a link for a just-started demo. */
const LATE_DEMO_GRACE_MS = 15 * 60 * 1000;

/** Sends the Meet link once a demo enters its final hour. Safe across app instances. */
export async function runDueDemoRequestReminders() {
  const now = new Date();
  const earliest = new Date(now.getTime() - LATE_DEMO_GRACE_MS);
  const dueBy = new Date(now.getTime() + REMINDER_LEAD_MS);
  const staleLock = new Date(now.getTime() - 10 * 60 * 1000);
  const due = await prisma.demoRequest.findMany({
    where: {
      status: "RESPONDED",
      scheduledAt: { gt: earliest, lte: dueBy },
      meetingLink: { not: null },
      reminderSentAt: null,
      OR: [{ reminderLockedAt: null }, { reminderLockedAt: { lt: staleLock } }],
    },
    orderBy: { scheduledAt: "asc" },
    take: 10,
  });

  let sent = 0;
  let skipped = 0;
  for (const item of due) {
    const claimed = await prisma.demoRequest.updateMany({
      where: {
        id: item.id,
        reminderSentAt: null,
        OR: [{ reminderLockedAt: null }, { reminderLockedAt: { lt: staleLock } }],
      },
      data: { reminderLockedAt: now },
    });
    if (!claimed.count) { skipped += 1; continue; }

    try {
      const admins = await prisma.user.findMany({
        where: { role: "SUPER_ADMIN", isActive: true, archivedAt: null },
        select: { email: true },
      });
      const adminEmails = [...new Set(admins.map((admin) => admin.email.trim()).filter(Boolean))];
      if (!adminEmails.length) throw new Error("No active Super Admin email is available for the meeting reminder.");

      const result = await sendDemoMeetingReminder({
        email: item.email,
        adminEmails,
        scheduledAt: item.scheduledAt!,
        meetingLink: item.meetingLink!,
      });
      if (!result.sent) throw new Error(result.error);

      await prisma.demoRequest.update({
        where: { id: item.id },
        data: { reminderSentAt: new Date(), reminderLockedAt: null },
      });
      broadcastAppEvent("demo_request_updated", {
        id: item.id,
        status: item.status,
        reminderSentAt: new Date().toISOString(),
      });
      sent += 1;
    } catch (error) {
      await prisma.demoRequest.updateMany({
        where: { id: item.id, reminderSentAt: null },
        data: { reminderLockedAt: null },
      }).catch(() => undefined);
      console.error(`[demo-request-reminder] Could not send reminder for ${item.id}:`, error);
      skipped += 1;
    }
  }

  return { due: due.length, sent, skipped };
}
