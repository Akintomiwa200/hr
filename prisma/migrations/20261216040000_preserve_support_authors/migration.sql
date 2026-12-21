-- Keep support conversations when an account is permanently removed.
ALTER TABLE "SupportTicket" ADD COLUMN "authorLabel" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN "authorLabel" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN "authorRole" TEXT;

UPDATE "SupportTicket" t SET "authorLabel" = u.email FROM "User" u WHERE t."authorId" = u.id;
UPDATE "SupportMessage" m SET "authorLabel" = u.email, "authorRole" = u.role::text FROM "User" u WHERE m."authorId" = u.id;

ALTER TABLE "SupportTicket" DROP CONSTRAINT "SupportTicket_authorId_fkey";
ALTER TABLE "SupportMessage" DROP CONSTRAINT "SupportMessage_authorId_fkey";
ALTER TABLE "SupportTicket" ALTER COLUMN "authorId" DROP NOT NULL;
ALTER TABLE "SupportMessage" ALTER COLUMN "authorId" DROP NOT NULL;
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
