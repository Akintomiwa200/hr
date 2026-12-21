-- PostgreSQL treats NULL company IDs as distinct in the existing compound index.
-- Consolidate equivalent platform roles before enforcing platform-only uniqueness.
BEGIN;
CREATE FUNCTION pg_temp.safe_role_json(value text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  RETURN value::jsonb;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

CREATE FUNCTION pg_temp.role_permission_set(value text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE parsed jsonb;
BEGIN
  parsed := pg_temp.safe_role_json(value);
  IF jsonb_typeof(parsed) <> 'array' OR parsed IS NULL THEN RETURN NULL; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(item ORDER BY item)
    FROM (SELECT DISTINCT item FROM jsonb_array_elements(parsed) AS elements(item)) AS sorted
  ), '[]'::jsonb);
END;
$$;

DO $$
DECLARE
  duplicate record;
  canonical record;
  legacy_key text;
BEGIN
  FOR duplicate IN
    SELECT id, first_value(id) OVER (
      PARTITION BY name ORDER BY "isCustom" ASC, "createdAt" ASC, id ASC
    ) AS canonical_id
    FROM "RoleDefinition"
    WHERE "companyId" IS NULL AND "baseRole" = 'SUPER_ADMIN'
  LOOP
    IF duplicate.id = duplicate.canonical_id THEN CONTINUE; END IF;
    SELECT * INTO canonical FROM "RoleDefinition" WHERE id = duplicate.canonical_id;
    IF EXISTS (
      SELECT 1 FROM "RoleDefinition" r WHERE r.id = duplicate.id
      AND r."isActive" = canonical."isActive"
      AND r."isCustom" = canonical."isCustom"
      AND (r.permissions IS NOT DISTINCT FROM canonical.permissions
        OR (pg_temp.role_permission_set(r.permissions) IS NOT NULL
          AND pg_temp.role_permission_set(r.permissions) = pg_temp.role_permission_set(canonical.permissions)))
    ) THEN
      -- Platform assignments live in user preferences, and employee roles have a foreign key.
      UPDATE "User" SET preferences = jsonb_set(
        pg_temp.safe_role_json(preferences), '{platformRoleId}', to_jsonb(canonical.id::text)
      )::text
      WHERE pg_temp.safe_role_json(preferences)->>'platformRoleId' = duplicate.id;
      UPDATE "Employee" SET "roleId" = canonical.id WHERE "roleId" = duplicate.id;
      DELETE FROM "RoleDefinition" WHERE id = duplicate.id;
    ELSE
      -- Preserve differing permissions as a distinct custom role.
      IF canonical.name = 'super_admin' THEN
        RAISE EXCEPTION 'Conflicting Super Admin role definitions require review before merging.';
      END IF;
      legacy_key := canonical.name || '_legacy_' || substr(md5(duplicate.id), 1, 12);
      UPDATE "RoleDefinition" SET name = legacy_key,
        label = label || ' (legacy ' || substr(md5(duplicate.id), 1, 6) || ')',
        "isCustom" = true, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = duplicate.id;
    END IF;
  END LOOP;
END;
$$;

CREATE UNIQUE INDEX "RoleDefinition_platform_name_unique"
  ON "RoleDefinition" (name)
  WHERE "companyId" IS NULL AND "baseRole" = 'SUPER_ADMIN';
COMMIT;
