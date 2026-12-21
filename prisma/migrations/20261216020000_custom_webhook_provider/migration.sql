-- Add the custom webhook provider used by the integration catalog.
ALTER TYPE "IntegrationProvider" ADD VALUE IF NOT EXISTS 'CUSTOM_WEBHOOK';
