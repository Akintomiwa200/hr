import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isCompanyAdmin, isSuperAdmin, normalizeRole } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { finishBillingCheckout, paystackConfigured, paystackRequest, reserveBillingCheckout } from "@/lib/billing-promotions";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session?.companyId || (!isCompanyAdmin(normalizeRole(session.role)) && !isSuperAdmin(normalizeRole(session.role))))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  if (!paystackConfigured()) return NextResponse.json({ error: "Card payments are not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const company = await prisma.company.findUnique({ where: { id: session.companyId }, select: { billingEmail: true } });
  if (!company) return NextResponse.json({ error: "Company not found." }, { status: 404 });
  let checkout;
  try {
    checkout = await reserveBillingCheckout(session.companyId, company.billingEmail || session.email,
      typeof body.planId === "string" ? body.planId : "", typeof body.code === "string" ? body.code.trim() || undefined : undefined);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not reserve checkout." }, { status: 400 });
  }
  if (checkout.status === "COMPLETED") return NextResponse.json({ completed: true });
  if (!checkout.payableMinor) {
    await finishBillingCheckout(checkout.reference);
    return NextResponse.json({ completed: true });
  }
  if (checkout.checkoutUrl) return NextResponse.json({ checkoutUrl: checkout.checkoutUrl });
  try {
    const callback = new URL("/api/subscription/card-callback", process.env.APP_URL!);
    const data = await paystackRequest("/transaction/initialize", {
      reference: checkout.reference, email: checkout.email, amount: String(checkout.payableMinor),
      currency: "NGN", channels: ["card"], callback_url: callback.toString(),
    });
    await prisma.billingCheckout.update({ where: { reference: checkout.reference }, data: { checkoutUrl: data.authorization_url } });
    return NextResponse.json({ checkoutUrl: data.authorization_url });
  } catch {
    // Retain the reservation on an ambiguous provider failure to prevent double spending.
    return NextResponse.json({ error: "Payment initialization could not be confirmed. Contact support with reference " + checkout.reference }, { status: 502 });
  }
}
