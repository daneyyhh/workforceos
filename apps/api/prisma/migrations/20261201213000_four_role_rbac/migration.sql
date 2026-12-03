-- WorkforceOS 4-Role RBAC Migration
-- Remaps legacy roles -> HR_ADMIN, FINANCE, MANAGER, EMPLOYEE
-- Enforces one-role-per-user at DB level without losing user or employee records.

-- 1. Ensure the 4 canonical roles exist
INSERT INTO "Role" ("id", "code", "name", "description", "isSystem", "isActive", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid(), 'HR_ADMIN', 'HR Admin', 'Complete application access across all WorkforceOS modules and system administration', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'FINANCE', 'Finance', 'Financial operations, salary administration, payroll runs, and statutory compliance', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'MANAGER', 'Manager', 'Authorized team and departmental management within reporting hierarchy', true, true, NOW(), NOW()),
  (gen_random_uuid(), 'EMPLOYEE', 'Employee', 'Personal employee self-service access', true, true, NOW(), NOW())
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "isSystem" = true,
  "isActive" = true,
  "updatedAt" = NOW();

-- 2. Snapshot backup table in case of emergency rollback (safe non-destructive metadata table)
CREATE TABLE IF NOT EXISTS "_rbac_migration_backup_20261201" (
  "userId" UUID NOT NULL,
  "previousRoleCode" VARCHAR(60) NOT NULL,
  "backedUpAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO "_rbac_migration_backup_20261201" ("userId", "previousRoleCode")
SELECT ur."userId", r."code"
FROM "UserRole" ur
JOIN "Role" r ON r."id" = ur."roleId";

-- 3. Remap legacy UserRole assignments to the 4 canonical role IDs
UPDATE "UserRole" ur
SET "roleId" = target."id"
FROM "Role" src, "Role" target
WHERE ur."roleId" = src."id"
  AND (
    (src."code" IN ('SUPER_ADMIN', 'HR_EXECUTIVE') AND target."code" = 'HR_ADMIN')
    OR (src."code" = 'FINANCE_ADMIN' AND target."code" = 'FINANCE')
    OR (src."code" IN ('DEPARTMENT_MANAGER', 'TEAM_LEADER') AND target."code" = 'MANAGER')
  )
  AND NOT EXISTS (
    SELECT 1 FROM "UserRole" dup
    WHERE dup."userId" = ur."userId" AND dup."roleId" = target."id"
  );

-- 4. Deduplicate UserRole rows so each user holds at most ONE primary role
-- Priority: HR_ADMIN (1) > FINANCE (2) > MANAGER (3) > EMPLOYEE (4)
DELETE FROM "UserRole" ur
WHERE ur."id" IN (
  SELECT sub."id"
  FROM (
    SELECT
      ur2."id",
      ROW_NUMBER() OVER (
        PARTITION BY ur2."userId"
        ORDER BY CASE r."code"
          WHEN 'HR_ADMIN' THEN 1
          WHEN 'FINANCE' THEN 2
          WHEN 'MANAGER' THEN 3
          WHEN 'EMPLOYEE' THEN 4
          ELSE 99
        END, ur2."assignedAt" ASC
      ) AS rn
    FROM "UserRole" ur2
    JOIN "Role" r ON r."id" = ur2."roleId"
  ) sub
  WHERE sub.rn > 1
);

-- 5. Assign default EMPLOYEE role to any user without a role mapping
INSERT INTO "UserRole" ("id", "userId", "roleId", "assignedAt")
SELECT gen_random_uuid(), u."id", emp_role."id", NOW()
FROM "User" u
CROSS JOIN (SELECT "id" FROM "Role" WHERE "code" = 'EMPLOYEE' LIMIT 1) emp_role
WHERE NOT EXISTS (SELECT 1 FROM "UserRole" ur WHERE ur."userId" = u."id");

-- 6. Remove obsolete role definitions only after all user assignments are migrated
DELETE FROM "Role"
WHERE "code" NOT IN ('HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE');

-- 7. Enforce one-role-per-user at PostgreSQL constraint level
DROP INDEX IF EXISTS "UserRole_userId_idx";
DROP INDEX IF EXISTS "UserRole_userId_roleId_key";
CREATE UNIQUE INDEX "UserRole_userId_key" ON "UserRole"("userId");

-- 8. Add session tokenVersion on User for immediate privilege-change invalidation
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 1;

-- 9. Add configurable payroll approval policy toggle on CompanySetting
ALTER TABLE "CompanySetting" ADD COLUMN IF NOT EXISTS "financeCanFinalizePayroll" BOOLEAN NOT NULL DEFAULT false;
