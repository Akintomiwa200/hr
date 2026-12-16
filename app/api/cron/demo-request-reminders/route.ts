import { NextResponse } from "next/server";
import { runDueDemoRequestReminders } from "@/lib/demo-request-reminders";

/**
 * Scheduled trigger for one-hour demo reminders. Vercel Cron sends
 * `Authorization: Bearer <CRON_SECRET>`; other schedulers can use the same
 * header or `x-cron-secret`.
 */
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : null;
  const secret = request.headers.get("x-cron-secret") ?? bearer;
  const expected =
    process.env.CRON_SECRET?.trim() || process.env.INTEGRATION_CRON_SECRET?.trim();

  if (expected && secret !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runDueDemoRequestReminders();
  return NextResponse.json({ success: true, at: new Date().toISOString(), summary });
}
