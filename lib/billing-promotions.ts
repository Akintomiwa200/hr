import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPlan, isPaidPlan } from "@/lib/subscription-plans";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";

export const paystackConfigured = () => Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.APP_URL);

export async function paystackRequest(path: string, body?: object) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("Card payments are not configured.");
  const response = await fetch(`https://api.paystack.co${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || !result.status) throw new Error("The payment provider could not complete the request.");
  return result.data;
}

function promotionDiscount(p: { valueType: string; value: number }, base: number) {
  return Math.min(base, p.valueType === "PERCENT" ? Math.floor(base * p.value / 100) : p.value);
}

export async function previewBillingCheckout(companyId: string, planId: string, code?: string) {
  if (!isPaidPlan(planId)) throw new Error("Choose a paid plan.");
  const baseMinor = Math.round(getPlan(planId).priceMonthly * 100);
  const [offers, wallet] = await Promise.all([
    prisma.billingPromotion.findMany({ where: { active: true, AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      { OR: [{ companyIds: { isEmpty: true } }, { companyIds: { has: companyId } }] },
      { OR: [{ planId: null }, { planId }] },
    ] } }),
    prisma.billingWallet.findUnique({ where: { companyId } }),
  ]);
  const usable = offers.filter(p => p.maxUses == null || p.uses < p.maxUses);
  const coupon = code ? usable.find(p => p.kind === "COUPON" && p.code === code.trim().toUpperCase()) : null;
  if (code && !coupon) throw new Error("This coupon is invalid, expired or unavailable for this plan.");
  const offer = coupon ?? usable.filter(p => p.kind === "DISCOUNT")
    .sort((a, b) => promotionDiscount(b, baseMinor) - promotionDiscount(a, baseMinor))[0];
  const discountMinor = offer ? promotionDiscount(offer, baseMinor) : 0;
  const creditMinor = Math.min(wallet?.balanceMinor ?? 0, baseMinor - discountMinor);
  return { baseMinor, discountMinor, creditMinor, payableMinor: baseMinor - discountMinor - creditMinor, offerName: offer?.name ?? null };
}

export async function reserveBillingCheckout(companyId: string, email: string, planId: string, code?: string) {
  if (!isPaidPlan(planId)) throw new Error("Choose a paid plan.");
  const baseMinor = Math.round(getPlan(planId).priceMonthly * 100);
  return prisma.$transaction(async (tx) => {
    // Serialize checkout creation for this company, including zero-credit checkouts.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}))::text`;
    const pending = await tx.billingCheckout.findFirst({ where: { companyId, status: "PENDING" } });
    if (pending) {
      const prior = pending.promotionId ? await tx.billingPromotion.findUnique({ where: { id: pending.promotionId } }) : null;
      const priorCode = prior?.kind === "COUPON" ? prior.code : "";
      if (pending.planId === planId && priorCode === (code?.trim().toUpperCase() ?? "")) return pending;
      throw new Error("A payment is already pending. Complete or reconcile it before starting another.");
    }
    const now = new Date();
    const eligible = await tx.billingPromotion.findMany({
      where: {
        active: true,
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          { OR: [{ companyIds: { isEmpty: true } }, { companyIds: { has: companyId } }] },
          { OR: [{ planId: null }, { planId }] },
        ],
      },
    });
    const usable = eligible.filter((p) => p.maxUses == null || p.uses < p.maxUses);
    const coupon = code ? usable.find((p) => p.kind === "COUPON" && p.code === code.trim().toUpperCase()) : null;
    if (code && !coupon) throw new Error("This coupon is invalid, expired or unavailable for this plan.");
    const promotion = coupon ?? usable.filter((p) => p.kind === "DISCOUNT")
      .sort((a, b) => promotionDiscount(b, baseMinor) - promotionDiscount(a, baseMinor))[0];
    const discountMinor = promotion ? promotionDiscount(promotion, baseMinor) : 0;
    const wallet = await tx.billingWallet.findUnique({ where: { companyId } });
    const creditMinor = Math.min(wallet?.balanceMinor ?? 0, baseMinor - discountMinor);
    const reference = `smarthr-${randomUUID()}`;
    if (creditMinor > 0) {
      await tx.billingWallet.update({ where: { companyId }, data: { balanceMinor: { decrement: creditMinor } } });
      await tx.billingCreditEntry.create({ data: { companyId, amountMinor: -creditMinor, reason: "Checkout credit reserved", reference: `${reference}-reserve` } });
    }
    if (promotion) {
      const updated = await tx.billingPromotion.updateMany({
        where: { id: promotion.id, active: true, ...(promotion.maxUses == null ? {} : { uses: { lt: promotion.maxUses } }) },
        data: { uses: { increment: 1 } },
      });
      if (!updated.count) throw new Error("This promotion is no longer available.");
    }
    return tx.billingCheckout.create({ data: {
      reference, companyId, planId, email, baseMinor, discountMinor, creditMinor,
      payableMinor: baseMinor - discountMinor - creditMinor, promotionId: promotion?.id,
    } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function finishBillingCheckout(reference: string, payment?: {
  amount: number; currency: string; email: string;
  authorization?: { channel?: string; signature?: string; brand?: string; last4?: string; exp_month?: string; exp_year?: string };
}) {
  const result = await prisma.$transaction(async (tx) => {
    const checkout = await tx.billingCheckout.findUnique({ where: { reference } });
    if (!checkout) throw new Error("Checkout not found.");
    if (checkout.status === "COMPLETED") return checkout;
    if (checkout.status !== "PENDING") throw new Error("Checkout is no longer pending.");
    if (checkout.payableMinor > 0 && (!payment || payment.amount !== checkout.payableMinor ||
      payment.currency !== "NGN" || payment.email.toLowerCase() !== checkout.email.toLowerCase())) {
      throw new Error("Payment does not match the checkout.");
    }
    const claim = await tx.billingCheckout.updateMany({ where: { reference, status: "PENDING" }, data: { status: "COMPLETED", completedAt: new Date() } });
    if (!claim.count) throw new Error("Checkout was already processed.");
    const company = await tx.company.findUnique({ where: { id: checkout.companyId }, select: { plan: true, currentPeriodEnd: true } });
    const end = company?.plan === checkout.planId && company.currentPeriodEnd && company.currentPeriodEnd > new Date()
      ? new Date(company.currentPeriodEnd) : new Date();
    end.setDate(end.getDate() + 30);
    await tx.company.update({ where: { id: checkout.companyId }, data: {
      plan: checkout.planId, subscriptionStatus: "ACTIVE", subscriptionProvider: "paystack",
      gatewayReference: reference, gatewayCheckoutUrl: null, gatewayLinkedAt: new Date(),
      currentPeriodEnd: end, trialEndsAt: null, isLocked: false, lockedAt: null,
    } });
    if (checkout.payableMinor > 0) await tx.transaction.create({ data: {
      reference, companyId: checkout.companyId, amount: checkout.payableMinor / 100,
      provider: "paystack", method: payment?.authorization?.channel ?? "card",
      description: `${checkout.planId} subscription`, status: "COMPLETED",
      meta: { discountMinor: checkout.discountMinor, creditMinor: checkout.creditMinor },
    } });
    const card = payment?.authorization;
    if (card?.channel === "card" && card.signature && card.last4) {
      await tx.billingCard.upsert({
        where: { companyId_fingerprint: { companyId: checkout.companyId, fingerprint: card.signature } },
        create: { companyId: checkout.companyId, fingerprint: card.signature, brand: card.brand ?? "Card", last4: card.last4, expiryMonth: card.exp_month, expiryYear: card.exp_year },
        update: { brand: card.brand ?? "Card", last4: card.last4, expiryMonth: card.exp_month, expiryYear: card.exp_year },
      });
    }
    return checkout;
  });
  broadcastAppEvent("subscription_updated", { companyId: result.companyId, planId: result.planId });
  return result;
}

export async function verifyBillingCheckout(reference: string) {
  const data = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (data.status !== "success" || data.reference !== reference) throw new Error("Payment has not been confirmed.");
  return finishBillingCheckout(reference, {
    amount: data.amount, currency: data.currency, email: data.customer?.email ?? "",
    authorization: data.authorization,
  });
}

/** Release a reservation only after the provider reports a failed transaction. */
export async function reconcileBillingCheckout(reference: string) {
  const data = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (data.reference !== reference) throw new Error("Payment reference mismatch.");
  if (data.status === "success") {
    await verifyBillingCheckout(reference);
    return "COMPLETED";
  }
  if (data.status !== "failed") throw new Error("The provider has not confirmed failure. The reservation remains open.");
  const companyId = await prisma.$transaction(async tx => {
    const checkout = await tx.billingCheckout.findUnique({ where: { reference } });
    if (!checkout || checkout.status !== "PENDING") throw new Error("Checkout is not pending.");
    const claim = await tx.billingCheckout.updateMany({ where: { reference, status: "PENDING" }, data: { status: "FAILED" } });
    if (!claim.count) throw new Error("Checkout already processed.");
    if (checkout.creditMinor) {
      await tx.billingWallet.update({ where: { companyId: checkout.companyId }, data: { balanceMinor: { increment: checkout.creditMinor } } });
      await tx.billingCreditEntry.create({ data: { companyId: checkout.companyId, amountMinor: checkout.creditMinor, reason: "Failed checkout credit released", reference: `${reference}-release` } });
    }
    if (checkout.promotionId) await tx.billingPromotion.update({ where: { id: checkout.promotionId }, data: { uses: { decrement: 1 } } });
    return checkout.companyId;
  });
  broadcastAppEvent("subscription_updated", { companyId, source: "billing_reconciled" });
  return "FAILED";
}
