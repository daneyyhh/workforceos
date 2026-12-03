# WorkforceOS V1.0 — Testing & Quality Assurance

## Test Layers
1. **Shared Core Unit Tests (`packages/shared`)**:
   - Indian numbering INR formatting (`₹1,25,000.50`), IEEE-754 decimal safety (`decimal.js`), and `Asia/Kolkata` timezone conversions.
2. **Backend Unit Tests (`apps/api/src/**/*.spec.ts`)**:
   - Payroll calculation engine (`payroll-calculator.spec.ts`): proration, overtime, EPF wage ceiling, ESI gross eligibility, state Professional Tax slabs, and New/Old TDS annualized projection.
3. **Backend API Integration & Security E2E (`apps/api/test/app.e2e-spec.ts`)**:
   - Runs against a real PostgreSQL instance using Supertest:
     - Health check & authentication enforcement
     - RBAC boundary checks (employee blocked from payroll runs, audit logs, and peer salary tabs/payslips)
     - Circular reporting hierarchy prevention
     - End-to-end payroll lifecycle (`create` → `calculate` → `approve` → `finalize/lock` → locked edit guard → PDF payslip stream)
     - Asset concurrent allocation protection
     - Document magic-byte rejection & signed download streaming
     - Secret redaction verification in audit logs
4. **Browser E2E (`apps/web/e2e/workforceos.spec.ts`)**:
   - Playwright end-to-end login, role-adapted navigation, dashboard, employees, payroll, reports, and self-service verification.

## Commands
```bash
pnpm typecheck
pnpm test
pnpm test:e2e:api
pnpm test:e2e:web
```
