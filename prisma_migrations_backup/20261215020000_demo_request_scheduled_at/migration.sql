ALTER TABLE "DemoRequest"
ADD COLUMN "scheduledAt" TIMESTAMP(3);

ALTER TABLE "DemoRequest"
ADD COLUMN "meetingLink" TEXT,
ADD COLUMN "googleCalendarEventId" TEXT,
ADD COLUMN "reminderSentAt" TIMESTAMP(3),
ADD COLUMN "reminderLockedAt" TIMESTAMP(3);

CREATE INDEX "DemoRequest_scheduledAt_reminderSentAt_idx"
ON "DemoRequest"("scheduledAt", "reminderSentAt");
