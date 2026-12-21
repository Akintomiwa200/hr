import { NextRequest, NextResponse } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import { isPaidPlan } from "@/lib/subscription-plans";
import { reconcileBillingCheckout } from "@/lib/billing-promotions";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || !hasPlatformPermission(session, "platform.credits.manage"))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const companyId = typeof body.companyId === "string" && body.companyId ? body.companyId : null;
  if (companyId && !await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } }))
    return NextResponse.json({ error: "Company not found." }, { status: 404 });
  try {
    if (body.action === "generateCoupon") {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = "SH-" + randomBytes(5).toString("hex").toUpperCase();
        if (!await prisma.billingPromotion.findUnique({ where: { code }, select: { id: true } }))
          return NextResponse.json({ code });
      }
      return NextResponse.json({ error: "Could not generate a coupon code. Please try again." }, { status: 503 });
    } else if (body.action === "reconcile" && typeof body.reference === "string" && /^smarthr-[a-f0-9-]{36}$/.test(body.reference)) {
      await reconcileBillingCheckout(body.reference);
    } else if (body.action === "grant" || body.action === "debit") {
      const amount = Number(body.amount);
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
      if (!companyId || !Number.isFinite(amount) || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001 || amount <= 0 || amount > 10000000 || !reason)
        return NextResponse.json({ error: "Choose a company, valid amount and reason." }, { status: 400 });
      const amountMinor = Math.round(amount * 100);
      const reference = typeof body.reference === "string" && /^[a-zA-Z0-9-]{20,80}$/.test(body.reference) ? body.reference : randomUUID();
      await prisma.$transaction(async (tx) => {
        const existing = await tx.billingCreditEntry.findUnique({ where: { reference } });
        if (existing) {
          if (existing.companyId !== companyId || existing.amountMinor !== (body.action === "debit" ? -amountMinor : amountMinor) || existing.reason !== reason) throw new Error("Reference already used.");
          return;
        }
        if (body.action === "debit") {
          const result = await tx.billingWallet.updateMany({ where: { companyId, balanceMinor: { gte: amountMinor } }, data: { balanceMinor: { decrement: amountMinor } } });
          if (!result.count) throw new Error("Insufficient credit.");
        } else {
          await tx.billingWallet.upsert({ where: { companyId }, create: { companyId, balanceMinor: amountMinor }, update: { balanceMinor: { increment: amountMinor } } });
        }
        await tx.billingCreditEntry.create({ data: { companyId, amountMinor: body.action === "debit" ? -amountMinor : amountMinor, reason, reference } });
      });
    } else if (body.action === "create" || body.action === "update") {
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
      const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
      const value = Number(body.value);
      const kind = body.kind === "COUPON" || body.kind === "DISCOUNT" ? body.kind : null;
      const valueType = body.valueType === "PERCENT" || body.valueType === "FIXED" ? body.valueType : null;
      const planId = typeof body.planId === "string" && body.planId ? body.planId : null;
      const companyIds: string[] = Array.isArray(body.companyIds)
        ? Array.from(new Set<string>(body.companyIds.filter((id: unknown): id is string => typeof id === "string" && !!id)))
        : companyId ? [companyId] : [];
      if (companyIds.length && await prisma.company.count({ where: { id: { in: companyIds } } }) !== companyIds.length)
        return NextResponse.json({ error: "One or more companies were not found." }, { status: 400 });
      const maxUses = body.maxUses == null || body.maxUses === "" ? null : Number(body.maxUses);
      const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
      if (!name || !/^[A-Z0-9_-]{3,40}$/.test(code) || !kind || !valueType ||
        !Number.isSafeInteger(value) || value <= 0 || value > (valueType === "PERCENT" ? 100 : 1000000000) ||
        (planId && !isPaidPlan(planId)) || (maxUses !== null && (!Number.isSafeInteger(maxUses) || maxUses < 1)) ||
        (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())))
        return NextResponse.json({ error: "Check the promotion details, value and expiry." }, { status: 400 });
      const data = { name, code, kind, valueType, value, planId, companyId: null, companyIds, maxUses, expiresAt };
      if (body.action === "update" && typeof body.id === "string") {
        await prisma.billingPromotion.update({ where: { id: body.id }, data });
      } else if (body.action === "create") {
        await prisma.billingPromotion.create({ data });
      } else return NextResponse.json({ error: "Offer ID is required." }, { status: 400 });
    } else if (body.action === "removeCard" && typeof body.id === "string") {
      await prisma.billingCard.delete({ where: { id: body.id } });
    } else if (body.action === "toggle" && typeof body.id === "string" && typeof body.active === "boolean") {
      await prisma.billingPromotion.update({ where: { id: body.id }, data: { active: body.active } });
    } else return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    await audit({
      actor: session, module: "platform-credits",
      action: body.action === "create" || body.action === "grant" ? "CREATE" : body.action === "removeCard" ? "DELETE" : "UPDATE",
      entityId: typeof body.id === "string" ? body.id : companyId ?? undefined,
      meta: { action: String(body.action), companyId, ...(Array.isArray(body.companyIds) ? { assignedCompanyIds: body.companyIds } : {}) },
    });
    broadcastAppEvent("subscription_updated", { companyId: companyId ?? undefined, source: "billing_promotions" });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not save. The code may already exist or the request may have changed." }, { status: 409 });
  }
}
