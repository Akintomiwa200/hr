-- Demo requests submitted from the marketing site are stored for the
-- platform admin request portal and responded to from inside the app.
CREATE TYPE "DemoRequestStatus" AS ENUM ('PENDING', 'RESPONDED');

CREATE TABLE "DemoRequest" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "status" "DemoRequestStatus" NOT NULL DEFAULT 'PENDING',
    "responseBody" TEXT,
    "respondedAt" TIMESTAMP(3),
    "respondedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DemoRequest_status_createdAt_idx" ON "DemoRequest"("status", "createdAt");
