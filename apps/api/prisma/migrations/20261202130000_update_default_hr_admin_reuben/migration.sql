-- Update default HR Admin display name to Reuben without creating duplicate accounts or altering credentials/RBAC.
UPDATE "Employee"
SET
  "firstName" = 'Reuben',
  "lastName" = '',
  "bankAccountHolder" = 'Reuben',
  "updatedAt" = NOW()
WHERE "workEmail" = 'hr.admin@workforceos.in'
  AND "employeeCode" = 'WOS-0002'
  AND "deletedAt" IS NULL;
