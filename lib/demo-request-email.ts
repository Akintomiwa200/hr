import { emailFromAddress, deliverMail } from "@/lib/email";

export type DemoRequestEmailInput = {
  email: string;
  to: string[];
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

/** HTML email template delivered to platform admins when a visitor requests a demo. */
export function renderDemoRequestEmail(email: string) {
  const safeEmail = escapeHtml(email);
  const createdAt = new Date().toLocaleString();

  return {
    subject: "New Smart HR demo request",
    text: [
      "A visitor requested a Smart HR demo.",
      "",
      `Email: ${email}`,
      `Received: ${createdAt}`,
      "",
      "Reply to this email to contact them.",
    ].join("\n"),
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>New Smart HR demo request</title></head>
<body style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:560px;margin:0 auto;padding:24px;">
  <div style="font-size:22px;font-weight:700;color:#7B61FF;margin-bottom:16px;">Smart HR</div>
  <h1 style="font-size:20px;margin:0 0 12px;">New demo request</h1>
  <p>A visitor requested a demo of Smart HR.</p>
  <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px;margin:20px 0;">
    <p style="margin:0 0 8px;font-size:13px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;">Request details</p>
    <p style="margin:0;"><strong>Email:</strong> ${safeEmail}</p>
    <p style="margin:8px 0 0;"><strong>Received:</strong> ${escapeHtml(createdAt)}</p>
  </div>
  <p>Reply to this email to contact the requester and arrange a demo.</p>
  <p style="margin-top:24px;font-size:12px;color:#9ca3af;">Smart HR — Modern HR for teams that move fast.</p>
</body>
</html>`,
  };
}

/** Send the demo-request template to all platform super admins. */
export async function sendDemoRequestEmail(input: DemoRequestEmailInput) {
  const template = renderDemoRequestEmail(input.email);

  return deliverMail({
    from: emailFromAddress(),
    to: input.to.join(", "),
    replyTo: input.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });
}
