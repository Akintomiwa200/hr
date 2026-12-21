import { NextRequest, NextResponse } from "next/server";
import { verifyBillingCheckout } from "@/lib/billing-promotions";

export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference") ?? "";
  let result = "pending";
  if (/^smarthr-[a-f0-9-]{36}$/.test(reference)) {
    try { await verifyBillingCheckout(reference); result = "success"; } catch { /* webhook may still arrive */ }
  }
  return NextResponse.redirect(new URL(`/settings/subscription?cardPayment=${result}`, request.url));
}
