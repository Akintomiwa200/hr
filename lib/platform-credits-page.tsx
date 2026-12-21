import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform-control";
import { CreditsManager, type CreditsSection } from "@/components/admin/credits-manager";
import { paystackConfigured } from "@/lib/billing-promotions";

export async function renderCreditsPage(section: CreditsSection) {
  await requirePlatformPermission("platform.credits.manage");
  try {
    const [companies, promotions, wallets, entries, cards, pending] = await Promise.all([
      prisma.company.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      section === "offers" || section === "discounts" ? prisma.billingPromotion.findMany({ where: { kind: section === "offers" ? "COUPON" : "DISCOUNT" }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
      section === "credits" ? prisma.billingWallet.findMany() : Promise.resolve([]),
      section === "credits" ? prisma.billingCreditEntry.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) : Promise.resolve([]),
      section === "cards" ? prisma.billingCard.findMany({ select: { id: true, companyId: true, brand: true, last4: true, expiryMonth: true, expiryYear: true }, orderBy: { updatedAt: "desc" } }) : Promise.resolve([]),
      section === "payments" ? prisma.billingCheckout.findMany({ select: { reference: true, companyId: true, planId: true, baseMinor: true, discountMinor: true, creditMinor: true, payableMinor: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 100 }) : Promise.resolve([]),
    ]);
    return <CreditsManager section={section} companies={companies} promotions={promotions.map(p => ({ ...p, createdAt: p.createdAt.toISOString(), expiresAt: p.expiresAt?.toISOString() ?? null }))}
      wallets={wallets} entries={entries.map(e => ({ ...e, createdAt: e.createdAt.toISOString() }))} cards={cards}
      pending={pending.map(p => ({ ...p, createdAt: p.createdAt.toISOString() }))} cardReady={paystackConfigured()} />;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    console.error("Unable to load platform credits", error);
    return <CreditsManager section={section} companies={[]} promotions={[]} wallets={[]} entries={[]} cards={[]} pending={[]}
      cardReady={paystackConfigured()} storageError={code === "P2021" || code === "P2022" ? "migration" : "connection"} />;
  }
}
