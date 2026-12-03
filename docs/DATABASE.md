# WorkforceOS V1.0 — Database Architecture

## Engine & ORM
- **Database**: PostgreSQL 16+ (UTF-8 encoding required for `₹` INR symbol).
- **ORM**: Prisma (`apps/api/prisma/schema.prisma`) with versioned SQL migrations in `apps/api/prisma/migrations/`.

## Modeling Principles
1. **UUID Primary Keys**: All tables use `@id @default(uuid()) @db.Uuid`.
2. **Exact Financial Types**: All monetary amounts use `@db.Decimal(14, 2)` (`NUMERIC(14,2)`) and leave balances use `@db.Decimal(6, 2)` (`NUMERIC(6,2)`).
3. **Effective-Dated Records**: `EmployeeShiftAssignment`, `EmployeeSalaryAssignment`, `LeavePolicy`, and `PayrollStatutoryRule` use `effectiveFrom` / `effectiveTo` ranges so historical calculations remain reproducible.
4. **Immutable Ledgers**: `LeaveTransaction` (with unique `idempotencyKey`), `EmploymentHistory`, `PayrollItemBreakdown`, `Payslip` snapshots, and `AuditLog` maintain full auditability.
5. **Relational Integrity**: Foreign keys restrict unsafe deletions (`Department` → `Employee`, `Designation` → `Employee`, `PayrollRun` → `Employee`).

## Managing Migrations
```bash
pnpm --filter @workforceos/api prisma:generate
pnpm --filter @workforceos/api prisma:migrate
pnpm --filter @workforceos/api prisma:deploy
pnpm --filter @workforceos/api prisma:seed
```
