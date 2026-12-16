import { runDueDemoRequestReminders } from "../../lib/demo-request-reminders.ts";

/** Netlify's published-deploy scheduler invokes this every minute. */
export default async function demoRequestReminders() {
  const result = await runDueDemoRequestReminders();
  console.info("[demo-request-reminder] Scheduled run:", result);
}

