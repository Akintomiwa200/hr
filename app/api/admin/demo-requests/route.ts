import { NextResponse } from "next/server";
import { isDemoRequestModelReady, prisma } from "@/lib/prisma";
import { requireSession, forbidden } from "@/lib/api-auth";

export async function GET() {
  const session = await requireSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "SUPER_ADMIN") return forbidden();

  if (!isDemoRequestModelReady()) {
    return NextResponse.json(
      { error: "The Request Portal is not ready yet. Run database migrations." },
      { status: 503 }
    );
  }

  const requests = await prisma.demoRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  return NextResponse.json({
    requests: requests.map((request) => ({
      id: request.id,
      email: request.email,
      status: request.status,
      responseBody: request.responseBody,
      respondedAt: request.respondedAt?.toISOString() ?? null,
      respondedBy: request.respondedBy,
      scheduledAt: request.scheduledAt?.toISOString() ?? null,
      reminderSentAt: request.reminderSentAt?.toISOString() ?? null,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    })),
  });
}
