-- Store the scheduled one-hour demo and the one-hour reminder lock.
-- These statements are idempotent so the migration can recover on databases
-- where the scheduling columns were already added manually or by db push.
ALTER TABLE "DemoRequest" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);
ALTER TABLE "DemoRequest" ADD COLUMN IF NOT EXISTS "meetingLink" TEXT;
ALTER TABLE "DemoRequest" ADD COLUMN IF NOT EXISTS "googleCalendarEventId" TEXT;
ALTER TABLE "DemoRequest" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "DemoRequest" ADD COLUMN IF NOT EXISTS "reminderLockedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "DemoRequest_scheduledAt_reminderSentAt_idx" ON "DemoRequest"("scheduledAt", "reminderSentAt");
