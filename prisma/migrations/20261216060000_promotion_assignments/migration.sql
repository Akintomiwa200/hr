ALTER TABLE "BillingPromotion" ADD COLUMN "companyIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "BillingPromotion" SET "companyIds" = ARRAY["companyId"] WHERE "companyId" IS NOT NULL;
