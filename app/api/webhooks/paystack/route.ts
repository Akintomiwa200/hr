import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyBillingCheckout } from "@/lib/billing-promotions";

export async function POST(request: NextRequest) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  const raw = Buffer.from(await request.arrayBuffer());
  const modern = request.headers.get("paystack-signature");
  let valid = false;
  if (modern && process.env.PAYSTACK_WEBHOOK_SECRET) {
    const parts = modern.split(",").map(part => part.trim());
    const timestamp = parts.find(part => /^t=\d+$/.test(part))?.slice(2);
    if (timestamp && Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300) {
      const expected = createHmac("sha512", process.env.PAYSTACK_WEBHOOK_SECRET).update(timestamp + ".").update(raw).digest();
      valid = parts.some(part => {
        const signature = part.match(/^v1=whk_[^:]+:([a-f0-9]{128})$/i)?.[1];
        return !!signature && timingSafeEqual(expected, Buffer.from(signature, "hex"));
      });
    }
  } else if (!modern && key) {
    const signature = request.headers.get("x-paystack-signature") ?? "";
    if (/^[a-f0-9]{128}$/i.test(signature)) {
      valid = timingSafeEqual(createHmac("sha512", key).update(raw).digest(), Buffer.from(signature, "hex"));
    }
  }
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (event.event === "charge.success" && /^smarthr-[a-f0-9-]{36}$/.test(event.data?.reference ?? "")) {
    try { await verifyBillingCheckout(event.data.reference); }
    catch { return NextResponse.json({ error: "Payment verification failed" }, { status: 500 }); }
  }
  return NextResponse.json({ received: true });
}
