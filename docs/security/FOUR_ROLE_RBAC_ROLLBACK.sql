-- Emergency Rollback Script for 20261201213000_four_role_rbac
-- Uses _rbac_migration_backup_20261201 snapshot captured during migration without dropping user/employee data.

BEGIN;

-- 1. Drop unique userId one-role constraint and restore multi-role index
DROP INDEX IF EXISTS "UserRole_userId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "UserRole_userId_roleId_key" ON "UserRole"("userId", "roleId");
CREATE INDEX IF NOT EXISTS "UserRole_userId_idx" ON "UserRole"("userId");

-- 2. Re-create legacy role definitions if restoring 7-role structure
INSERT INTO "Role" ("id", "code", "name", "description", "isSystem", "isActive", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid(), 'SUPER_ADMIN', 'Super Admin', 'Restored legacy Super Admin role', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'HR_EXECUTIVE', 'HR Executive', 'Restored legacy HR Executive role', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'DEPARTMENT_MANAGER', 'Department Manager', 'Restored legacy Department Manager role', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'TEAM_LEADER', 'Team Leader', 'Restored legacy Team Leader role', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'FINANCE_ADMIN', 'Finance Administrator', 'Restored legacy Finance Administrator role', true, true, NOW(), NOW())
ON CONFLICT ("code") DO NOTHING;

-- 3. Restore original user role assignments from backup table if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = '_rbac_migration_backup_20261201') THEN
    DELETE FROM "UserRole";
    INSERT INTO "UserRole" ("id", "userId", "roleId", "assignedAt")
    SELECT gen_random_uuid(), b."userId", r."id", NOW()
    FROM "_rbac_migration_backup_20261201" b
    JOIN "Role" r ON r."code" = b."previousRoleCode"
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

COMMIT;
