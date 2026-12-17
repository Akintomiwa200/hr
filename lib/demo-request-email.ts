import { emailFromAddress, deliverMail } from "@/lib/email";
import { getAppUrl } from "@/lib/constants/auth";

export type DemoRequestEmailInput = {
  email: string;
  to: string[];
  receivedAt?: Date | string;
};

export type DemoRequestReplyInput = {
  email: string;
  message: string;
  receivedAt?: Date | string;
  scheduledAt?: Date | string;
  meetingLink?: string;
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

function formatReceivedAt(value?: Date | string) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Keeps reminder copy accurate for both normal and short-notice demos. */
function reminderTiming(value: Date | string) {
  const minutes = Math.max(0, Math.round((new Date(value).getTime() - Date.now()) / 60_000));
  if (minutes === 0) return "starting now";
  if (minutes === 1) return "starting in 1 minute";
  if (minutes < 60) return `starting in about ${minutes} minutes`;
  return "starting in about one hour";
}

/** HTML email template delivered to platform admins when a visitor requests a demo. */
export function renderDemoRequestEmail(email: string, receivedAt?: Date | string) {
  const safeEmail = escapeHtml(email);
  const received = formatReceivedAt(receivedAt);
  const portalUrl = `${getAppUrl()}/admin/control/demo-requests`;
  const subject = "Action required: New Smart HR demo request";

  return {
    subject,
    text: [
      "SMART HR | NEW DEMO REQUEST",
      "A prospective customer submitted a demo request from the Smart HR homepage.",
      "",
      "REQUEST DETAILS",
      `Contact email: ${email}`,
      `Received: ${received} (West Africa Time)`,
      "",
      "ACTION REQUIRED",
      "Review the request and send a clear, helpful reply. The requester asked to learn more about Smart HR and may be evaluating HR software for their organization.",
      "",
      "HOW TO RESPOND",
      `1. Open the Super Admin Request Portal: ${portalUrl}`,
      "2. Review the contact email and the time the request was received.",
      "3. Use the response box to introduce the next step, such as arranging a product walkthrough or asking what the requester would like to discuss.",
      "4. Send the response from the portal. The app will email it to the requester and record the response in the request history.",
      "",
      "This homepage form collected the requester's email address only. No company name, phone number, preferred schedule, or product requirements were submitted, so ask for any details you need in your reply.",
      "",
      "This is an automated notification for platform administrators. Please do not forward it outside the Smart HR team.",
      "Smart HR Platform Administration",
    ].join("\n"),
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#f4f5f9;font-family:Arial,Helvetica,sans-serif;color:#172033;line-height:1.65;">
  <div style="max-width:640px;margin:0 auto;padding:28px 16px;">
  <div style="overflow:hidden;background:#fff;border:1px solid #e7e8ef;border-radius:18px;">
  <div style="background:#17152b;padding:24px 30px;"><div style="font-size:22px;font-weight:700;color:#fff;">Smart HR</div><div style="margin-top:3px;font-size:12px;color:#c9c5e6;">Platform administration</div></div>
  <div style="padding:30px;">
  <div style="display:inline-block;border-radius:999px;background:#fff7e6;color:#925f00;padding:5px 11px;font-size:11px;font-weight:700;letter-spacing:.05em;">NEW REQUEST · ACTION REQUIRED</div>
  <h1 style="margin:16px 0 8px;font-size:24px;line-height:1.3;color:#17152b;">A prospective customer requested a demo</h1>
  <p style="margin:0;color:#596174;">A visitor used the request form on the Smart HR homepage. Please review the contact details below and follow up with a useful next step.</p>
  <div style="margin:24px 0;border:1px solid #e5defe;border-radius:14px;background:#f8f6ff;padding:20px;">
    <div style="margin-bottom:14px;color:#6b51d8;font-size:11px;font-weight:700;letter-spacing:.08em;">REQUEST DETAILS</div>
    <div style="padding:10px 0;border-top:1px solid #e8e3f8;"><div style="font-size:11px;color:#73798a;">CONTACT EMAIL</div><a href="mailto:${safeEmail}" style="font-size:16px;font-weight:700;color:#5b43c5;">${safeEmail}</a></div>
    <div style="padding-top:10px;border-top:1px solid #e8e3f8;"><div style="font-size:11px;color:#73798a;">RECEIVED</div><div style="font-size:14px;font-weight:600;color:#252b3a;">${escapeHtml(received)} (West Africa Time)</div></div>
  </div>
  <h2 style="margin:0 0 8px;font-size:16px;color:#17152b;">What to do next</h2>
  <ol style="margin:0 0 20px;padding-left:21px;color:#4b5365;"><li style="margin:7px 0;">Open the Request Portal and review the request.</li><li style="margin:7px 0;">Reply with a relevant next step, such as arranging a product walkthrough or learning about the organization's needs.</li><li style="margin:7px 0;">Send your message in the portal. The reply will be emailed to the requester and saved to this request.</li></ol>
  <div style="margin:20px 0;padding:14px 16px;border-left:3px solid #7b61ff;background:#f7f7fb;color:#555d70;font-size:13px;"><strong>Information available:</strong> the homepage form collects the email address only. It does not include a name, company, phone number, preferred meeting time, or product requirements. Ask for any details you need in your reply.</div>
  <a href="${portalUrl}" style="display:inline-block;background:#6b53df;color:#fff;text-decoration:none;padding:13px 20px;border-radius:10px;font-weight:700;">Open Request Portal</a>
  <p style="margin:22px 0 0;color:#73798a;font-size:12px;">This automated message was sent to active Smart HR Super Admins. Keep customer contact details within the team and use the portal to maintain the response history.</p>
  </div></div><p style="margin:16px 0;text-align:center;color:#969bad;font-size:11px;">Smart HR · Modern HR for teams that move fast</p>
  </div>
</body>
</html>`,
  };
}

/** Send the demo-request template to all platform super admins. */
export async function sendDemoRequestEmail(input: DemoRequestEmailInput) {
  const template = renderDemoRequestEmail(input.email, input.receivedAt);

  return deliverMail({
    from: emailFromAddress(),
    to: input.to.join(", "),
    replyTo: input.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });
}

/** Response sent by a super admin from the in-app Request Portal. */
export function renderDemoRequestReply(input: DemoRequestReplyInput) {
  const received = formatReceivedAt(input.receivedAt);
  const appointment = input.scheduledAt ? formatReceivedAt(input.scheduledAt) : null;
  const safeMessage = escapeHtml(input.message).replace(/\n/g, "<br>");
  const safeEmail = escapeHtml(input.email);
  const subject = "Your Smart HR demo request — next steps";

  return {
    subject,
    text: [
      "SMART HR | DEMO REQUEST FOLLOW-UP",
      `To: ${input.email}`,
      "",
      "Hello,",
      "Thank you for contacting Smart HR through our website and requesting a product demo. We appreciate your interest.",
      "",
      "YOUR REQUEST",
      `We received your request on ${received} (West Africa Time) for ${input.email}.`,
      "",
      "MESSAGE FROM THE SMART HR TEAM",
      input.message,
      "",
      ...(appointment ? ["PROPOSED DEMO APPOINTMENT", `${appointment} (West Africa Time)`, "Please reply to confirm this time or suggest another suitable time.", ""] : []),
      ...(appointment && input.meetingLink ? ["MEETING LINK", "For security, we will email your meeting link to you and our Smart HR host shortly before the demo begins, normally about one hour before.", ""] : []),
      "WHAT HAPPENS NEXT",
      "Please reply to this email if you would like to share more about your organization, the HR processes you want to improve, the number of people on your team, or a suitable time for a conversation. A member of our team can use that information to guide the next discussion.",
      "",
      "If you did not submit this request, or you no longer wish to be contacted about a demo, reply to this email and let us know.",
      "",
      "Thank you,",
      "The Smart HR Team",
      "Modern HR for teams that move fast.",
      "",
      "This message was sent in response to a demo request submitted through the Smart HR website.",
    ].join("\n"),
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#f4f5f9;font-family:Arial,Helvetica,sans-serif;color:#172033;line-height:1.65;">
  <div style="max-width:640px;margin:0 auto;padding:28px 16px;"><div style="overflow:hidden;background:#fff;border:1px solid #e7e8ef;border-radius:18px;">
  <div style="background:#17152b;padding:24px 30px;"><div style="font-size:22px;font-weight:700;color:#fff;">Smart HR</div><div style="margin-top:3px;font-size:12px;color:#c9c5e6;">People operations, made clearer</div></div>
  <div style="padding:30px;">
  <div style="display:inline-block;border-radius:999px;background:#eefbf3;color:#187344;padding:5px 11px;font-size:11px;font-weight:700;letter-spacing:.05em;">DEMO REQUEST FOLLOW-UP</div>
  <h1 style="margin:16px 0 8px;font-size:24px;line-height:1.3;color:#17152b;">Thank you for your interest in Smart HR</h1>
  <p style="margin:0;color:#596174;">Hello, and thank you for requesting a Smart HR demo through our website. We appreciate the opportunity to learn about your team and show you how Smart HR may support your work.</p>
  <div style="margin:22px 0;border:1px solid #e7e8ef;border-radius:14px;padding:17px 19px;">
    <div style="margin-bottom:10px;color:#6b51d8;font-size:11px;font-weight:700;letter-spacing:.08em;">YOUR REQUEST</div>
    <div style="font-size:13px;color:#73798a;">Contact email</div><div style="font-size:14px;font-weight:600;color:#252b3a;">${safeEmail}</div>
    <div style="margin-top:10px;font-size:13px;color:#73798a;">Received</div><div style="font-size:14px;font-weight:600;color:#252b3a;">${escapeHtml(received)} (West Africa Time)</div>
  </div>
  <h2 style="margin:24px 0 10px;font-size:16px;color:#17152b;">A message from our team</h2>
  <div style="border-left:3px solid #7b61ff;background:#f8f6ff;border-radius:0 12px 12px 0;padding:17px 19px;color:#34394a;">${safeMessage}</div>
  ${appointment ? `<div style="margin:20px 0;border:1px solid #cdebd9;border-radius:14px;background:#f1fbf5;padding:18px 20px;"><div style="margin-bottom:7px;color:#187344;font-size:11px;font-weight:700;letter-spacing:.08em;">PROPOSED DEMO APPOINTMENT</div><div style="font-size:18px;font-weight:700;color:#172b20;">${escapeHtml(appointment)} (West Africa Time)</div><p style="margin:8px 0 0;color:#52655a;font-size:13px;">Please reply to confirm this time or suggest another time that works better for you.</p></div>` : ""}
  ${appointment && input.meetingLink ? `<p style="margin:0;color:#596174;">We will email the meeting link to you shortly before the demo begins, normally about one hour before, so it is easy to find when you are ready to join.</p>` : ""}
  <h2 style="margin:24px 0 8px;font-size:16px;color:#17152b;">What happens next?</h2>
  <p style="margin:0;color:#596174;">Reply to this email to tell us what you would like to see or discuss. You may find it helpful to share your organization's size, the HR processes you want to improve, any questions you have, and a convenient time for a conversation. We will use those details to make the follow-up relevant to you.</p>
  <p style="margin:17px 0 0;color:#596174;">If you did not submit this request, or you no longer wish to be contacted about a demo, reply to this email and let us know.</p>
  <p style="margin:24px 0 0;color:#252b3a;">Thank you,<br /><strong>The Smart HR Team</strong><br /><span style="color:#73798a;font-size:13px;">Modern HR for teams that move fast.</span></p>
  </div></div><p style="margin:16px 0;text-align:center;color:#969bad;font-size:11px;">This message was sent in response to a demo request submitted through the Smart HR website.</p></div>
</body>
</html>`,
  };
}

/** Deliver the super admin's response back to the requester. */
export async function sendDemoRequestReply(input: DemoRequestReplyInput) {
  const template = renderDemoRequestReply(input);

  return deliverMail({
    from: emailFromAddress(),
    to: input.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });
}

export type DemoMeetingReminderInput = {
  email: string;
  adminEmails: string[];
  scheduledAt: Date | string;
  meetingLink: string;
};

/** One-hour reminder delivered to the prospective customer and discreetly BCC'd to Super Admins. */
export async function sendDemoMeetingReminder(input: DemoMeetingReminderInput) {
  const when = formatReceivedAt(input.scheduledAt);
  const timing = reminderTiming(input.scheduledAt);
  const safeEmail = escapeHtml(input.email);
  const safeLink = escapeHtml(input.meetingLink);
  const subject = `Smart HR demo ${timing} — your meeting link`;
  const text = [
    `SMART HR | YOUR DEMO IS ${timing.toUpperCase()}`,
    "",
    `Your Smart HR demo is scheduled for ${when} (West Africa Time).`,
    "",
    "JOIN YOUR MEETING",
    input.meetingLink,
    "",
    "Please join a few minutes before the scheduled start time and check that your microphone and speakers are ready. If you cannot attend, reply to this email as soon as possible so we can arrange another time.",
    "",
    `This reminder was sent to ${input.email} and the Smart HR demo host.`,
    "The Smart HR Team",
  ].join("\n");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#f4f5f9;font-family:Arial,Helvetica,sans-serif;color:#172033;line-height:1.65;"><div style="max-width:640px;margin:0 auto;padding:28px 16px;"><div style="overflow:hidden;background:#fff;border:1px solid #e7e8ef;border-radius:18px;">
<div style="background:#17152b;padding:24px 30px;"><div style="font-size:22px;font-weight:700;color:#fff;">Smart HR</div><div style="margin-top:3px;font-size:12px;color:#c9c5e6;">Demo meeting reminder</div></div>
<div style="padding:30px;"><div style="display:inline-block;border-radius:999px;background:#fff7e6;color:#925f00;padding:5px 11px;font-size:11px;font-weight:700;letter-spacing:.05em;">${timing.toUpperCase()}</div>
<h1 style="margin:16px 0 8px;font-size:24px;line-height:1.3;color:#17152b;">Your Smart HR demo is coming up</h1><p style="margin:0;color:#596174;">Hello, this is a reminder of your scheduled product demonstration with the Smart HR team.</p>
<div style="margin:22px 0;border:1px solid #e5defe;border-radius:14px;background:#f8f6ff;padding:18px 20px;"><div style="font-size:11px;font-weight:700;letter-spacing:.08em;color:#6b51d8;">SCHEDULED TIME</div><div style="margin-top:5px;font-size:18px;font-weight:700;color:#252b3a;">${escapeHtml(when)} (West Africa Time)</div><div style="margin-top:8px;font-size:12px;color:#73798a;">Contact: ${safeEmail}</div></div>
<a href="${safeLink}" style="display:inline-block;background:#6b53df;color:#fff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:700;">Join the demo meeting</a>
<p style="margin:20px 0 0;color:#596174;">Please join a few minutes before the scheduled start and check that your microphone and speakers are ready. If you cannot attend or need to change the time, reply to this email as soon as possible.</p>
<p style="margin:22px 0 0;color:#252b3a;">We look forward to speaking with you,<br/><strong>The Smart HR Team</strong></p>
</div></div><p style="margin:16px 0;text-align:center;color:#969bad;font-size:11px;">This reminder was sent to you and the Smart HR demo host.</p></div></body></html>`;

  return deliverMail({
    from: emailFromAddress(),
    to: input.email,
    bcc: input.adminEmails,
    subject,
    text,
    html,
  });
}
