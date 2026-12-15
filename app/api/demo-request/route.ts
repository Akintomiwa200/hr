import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendDemoRequestEmail } from "@/lib/demo-request-email";

const demoRequestSchema = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const parsed = demoRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const superAdmins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN", isActive: true, archivedAt: null },
    select: { email: true },
  });

  const recipients = superAdmins
    .map((admin) => admin.email.trim())
    .filter(Boolean);

  const fallback = process.env.CONTACT_SALES_EMAIL?.trim();
  if (recipients.length === 0 && fallback) recipients.push(fallback);

  if (recipients.length === 0) {
    console.error("[demo-request] No active super admin email found.");
    return NextResponse.json(
      { error: "Demo requests are unavailable right now. Please try again later." },
      { status: 503 }
    );
  }

  const result = await sendDemoRequestEmail({
    email: parsed.data.email,
    to: [...new Set(recipients)],
  });

  if (!result.sent) {
    console.error("[demo-request] Email delivery failed:", result.error);
    return NextResponse.json(
      { error: "We couldn't send your demo request right now. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true });
}
