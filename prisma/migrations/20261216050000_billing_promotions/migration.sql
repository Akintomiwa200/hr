CREATE TABLE "BillingPromotion" (
  "id" TEXT PRIMARY KEY, "code" TEXT NOT NULL, "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL, "valueType" TEXT NOT NULL, "value" INTEGER NOT NULL,
  "planId" TEXT, "companyId" TEXT, "maxUses" INTEGER, "uses" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true, "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "BillingPromotion_code_key" ON "BillingPromotion"("code");
CREATE INDEX "BillingPromotion_active_expiresAt_idx" ON "BillingPromotion"("active", "expiresAt");
CREATE TABLE "BillingWallet" (
  "companyId" TEXT PRIMARY KEY, "balanceMinor" INTEGER NOT NULL DEFAULT 0, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "BillingCreditEntry" (
  "id" TEXT PRIMARY KEY, "companyId" TEXT NOT NULL, "amountMinor" INTEGER NOT NULL,
  "reason" TEXT NOT NULL, "reference" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "BillingCreditEntry_reference_key" ON "BillingCreditEntry"("reference");
CREATE INDEX "BillingCreditEntry_companyId_createdAt_idx" ON "BillingCreditEntry"("companyId", "createdAt");
CREATE TABLE "BillingCheckout" (
  "id" TEXT PRIMARY KEY, "reference" TEXT NOT NULL, "companyId" TEXT NOT NULL, "planId" TEXT NOT NULL,
  "email" TEXT NOT NULL, "baseMinor" INTEGER NOT NULL, "discountMinor" INTEGER NOT NULL,
  "creditMinor" INTEGER NOT NULL, "payableMinor" INTEGER NOT NULL, "promotionId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING', "checkoutUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "completedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "BillingCheckout_reference_key" ON "BillingCheckout"("reference");
CREATE INDEX "BillingCheckout_companyId_createdAt_idx" ON "BillingCheckout"("companyId", "createdAt");
CREATE TABLE "BillingCard" (
  "id" TEXT PRIMARY KEY, "companyId" TEXT NOT NULL, "fingerprint" TEXT NOT NULL,
  "brand" TEXT NOT NULL, "last4" TEXT NOT NULL, "expiryMonth" TEXT, "expiryYear" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "BillingCard_companyId_fingerprint_key" ON "BillingCard"("companyId", "fingerprint");
