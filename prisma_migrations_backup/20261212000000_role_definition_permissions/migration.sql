-- Custom roles can opt into an explicit, granular privilege list.
-- NULL keeps the previous behaviour: inherit every privilege from baseRole.
ALTER TABLE "RoleDefinition" ADD COLUMN "permissions" TEXT;
