import { NextResponse } from "next/server";
import { runDueDemoRequestReminders } from "@/lib/demo-request-reminders";

/**
 * External cron trigger for one-hour demo reminders. Netlify also calls the
 * published function directly; this endpoint covers hosts that only run cron.
 */
export async function POST(request: Request) {
  const secret = request.headers.get("x-cron-secret");
  const expected = process.env.INTEGRATION_CRON_SECRET;

  if (expected && secret !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runDueDemoRequestReminders();
  return NextResponse.json({ success: true, at: new Date().toISOString(), summary });
}
