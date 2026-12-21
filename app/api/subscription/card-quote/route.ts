import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isCompanyAdmin, isSuperAdmin, normalizeRole } from "@/lib/roles";
import { previewBillingCheckout } from "@/lib/billing-promotions";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session?.companyId || (!isCompanyAdmin(normalizeRole(session.role)) && !isSuperAdmin(normalizeRole(session.role))))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  try {
    return NextResponse.json(await previewBillingCheckout(session.companyId, typeof body.planId === "string" ? body.planId : "",
      typeof body.code === "string" ? body.code.trim() || undefined : undefined));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not calculate price." }, { status: 400 });
  }
}
