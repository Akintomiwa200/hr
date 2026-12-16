import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import { sendDemoRequestEmail } from "@/lib/demo-request-email";
import { createNotification } from "@/lib/notifications";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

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

  const email = parsed.data.email;
  const superAdmins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN", isActive: true, archivedAt: null },
    select: { id: true, email: true },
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

  let receivedAt = new Date();
  if (!isDemoRequestModelReady()) {
    return NextResponse.json(
      { error: "Demo requests are temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  let demoRequest;
  try {
    demoRequest = await prisma.demoRequest.create({ data: { email } });
    receivedAt = demoRequest.createdAt;
  } catch (error) {
    console.error("[demo-request] Could not persist request:", error);
    return NextResponse.json(
      { error: "We couldn't save your demo request right now. Please try again." },
      { status: 503 }
    );
  }

  await Promise.all(superAdmins.map(async (admin) => {
    try {
      await createNotification({
        userId: admin.id,
        type: "demo_request",
        title: "New demo request",
        message: `${email} requested a Smart HR demo.`,
        href: "/admin/control/demo-requests",
      });
    } catch (error) {
      console.error(`[demo-request] Could not notify admin ${admin.id}:`, error);
    }
  }));

  broadcastAppEvent("demo_request_updated", {
    id: demoRequest.id,
    email: demoRequest.email,
  });

  const result = await sendDemoRequestEmail({
    email,
    to: [...new Set(recipients)],
    receivedAt,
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
