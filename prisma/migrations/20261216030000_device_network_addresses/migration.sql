ALTER TABLE "AttendanceDevice"
  ADD COLUMN IF NOT EXISTS "reportedIpAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "peerIpAddress" TEXT;
