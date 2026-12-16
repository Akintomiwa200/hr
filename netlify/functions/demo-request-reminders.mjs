const CRON_PATH = "/api/cron/demo-request-reminders";

function appOrigin() {
  const candidates = [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.SITE_URL,
  ];

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value.replace(/\/$/, "");
  }
  return null;
}

/** Netlify's published-deploy scheduler invokes this every minute. */
export default async function demoRequestReminders() {
  const origin = appOrigin();
  if (!origin) {
    throw new Error("Set APP_URL (or Netlify URL) so the reminder job can reach the app.");
  }

  const headers = { "content-type": "application/json" };
  const secret = process.env.INTEGRATION_CRON_SECRET?.trim();
  if (secret) headers["x-cron-secret"] = secret;

  const response = await fetch(`${origin}${CRON_PATH}`, {
    method: "POST",
    headers,
    body: "{}",
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Demo reminder cron failed (${response.status}): ${detail}`);
  }

  const result = await response.json();
  console.info("[demo-request-reminder] Scheduled run:", result);
  return result;
}
