# WorkforceOS Four-Role Access Control Architecture (RBAC)

## 1. Core Principles

WorkforceOS V2.1 implements strict server-side Role-Based Access Control (RBAC) built around **exactly four predefined system roles**:

| Code | Display Name | Primary Purpose | Default Data Scope |
| --- | --- | --- | --- |
| `HR_ADMIN` | HR Admin | Complete platform access across all HR, talent, operations, security, and RBAC administration | `ALL` |
| `FINANCE` | Finance | Salary structures, statutory rules, payroll processing, payslips, FnF settlements, financial audit & reports | `ALL` (financial & summary data only) |
| `MANAGER` | Manager | Departmental & hierarchical team management: attendance/leave/shift/overtime approvals, team goals & reviews, dept hiring requests | `DEPARTMENT` (strictly scoped) |
| `EMPLOYEE` | Employee | Personal self-service: own profile, attendance, leave, payslips, documents, assigned assets, self-assessment | `SELF` |

No additional predefined roles or custom role creation/deletion are permitted. Roles are locked to these four definitions at both the service layer (`RolesService`) and UI (`/settings/roles`).

## 2. One Primary Role Per User

- **PostgreSQL enforcement**: `UserRole.userId` carries a database-level `UNIQUE` constraint (`UserRole_userId_key`), guaranteeing each `User` record holds at most one active `Role`.
- **Single-role API contract**: `POST /api/v1/users` and `PATCH /api/v1/users/:id` accept `roleId` (or a single-element legacy `roleIds`) and reject empty, multi-role, or unrecognized role assignments with `400 Bad Request`.

## 3. Role Boundaries & Enforcement Summary

### HR Admin (`HR_ADMIN`)
- Full CRUD, approval, configuration, import/export, role-permission tuning (for `FINANCE`, `MANAGER`, `EMPLOYEE`), user activation/deactivation, password resets, and full audit log visibility.
- `HR_ADMIN` permissions themselves are immutable to prevent accidental administrative lockout.

### Finance (`FINANCE`)
- **Permitted**:
  - Manage salary components, salary structures, Indian statutory rules (EPF/ESI/PT/TDS), and employee salary/bank/PAN/UAN assignments.
  - Create payroll runs, add bonuses/deductions/adjustments, calculate payroll previews, mark finalized payroll runs as `PAID`, generate/download employee payslips, export bank transfer CSVs, and calculate offboarding FnF settlements.
  - View read-only company statutory identifiers, payroll policies, approved overtime/attendance/leave summaries needed for payroll accuracy, and scoped financial audit logs (`PayrollRun`, `PayrollAdjustment`, `SalaryStructure`, `EmployeeSalary`, `OvertimeRecord`, `OffboardingProcess`).
- **Restricted (`403 Forbidden` or data stripped)**:
  - Cannot create, edit, deactivate, or reactivate employees or upload/download confidential HR documents, identity proofs (`IDENTITY`), or resumes (`RESUME`).
  - Cannot access recruitment (`recruitment`, `candidates`, `interviews`), biometric devices (`biometrics`), confidential performance reviews (`performance`), company asset inventory (`assets`), leave policy configuration, or user/role security settings.
  - Cannot approve resignations, record exit interviews, or complete offboarding deactivation.
  - **Payroll Finalization Separation**: `CompanySetting.financeCanFinalizePayroll` defaults to `false`. While Finance calculates, previews, adjusts, and marks runs `PAID`, **only `HR_ADMIN`** can approve (`/payroll/runs/:id/approve`) and finalize/lock (`/payroll/runs/:id/finalize`) payroll unless an HR Admin explicitly enables delegation in Company Settings.

### Manager (`MANAGER`)
- **Permitted (Hierarchy-Scoped via `HierarchyScopeService`)**:
  - View dashboard KPIs, profiles (without financial/bank/PAN or confidential HR tabs), attendance records/anomalies, leave requests, onboarding checklists, and allocated assets **only** for direct/indirect reporting subordinates, departments they head (`Department.headEmployeeId`), or teams they lead (`Team.leadId`). Unrelated employees in other sub-trees or departments are excluded and direct access returns `403`.
  - Approve or reject attendance adjustments, leave requests (cannot approve own leave), overtime requests, and shift swap requests within scope.
  - Assign/rotate shifts for team/department members (`POST /shifts/assign`, `/shifts/rotate`, `/shifts-v2/bulk-assign`).
  - Submit hiring requests for their own department (`DRAFT` status), view department applicants, record interview feedback, create team goals, and submit manager performance reviews.
  - Submit asset allocation/damage requests to HR Admin (`POST /assets/requests`) and view scoped team attendance/leave/performance/headcount/turnover reports.
- **Restricted (`403 Forbidden`)**:
  - Zero access to company payroll runs, salary structures/components, payroll reports, other employees' bank accounts/payslips, global shift template/pattern modifications, leave policies/accruals, asset inventory management, confidential HR documents, audit logs, biometric hardware, or user/role management.
  - Cannot convert hired candidates, send job offers, create organization rating scales/review cycles, or finalize completed HR reviews.

### Employee (`EMPLOYEE`)
- **Permitted (Self-Service Only)**:
  - View and update permitted personal profile fields (`My Profile`), change own password, and update notification preferences.
  - Clock in/out (including consent-gated geolocation / work mode), view own timesheet & shift schedule, submit/accept/decline shift swaps, submit own availability & overtime, apply/cancel own leave requests, submit own onboarding tasks, download own payslips & personal non-confidential documents, view own allocated assets & report damage/return requests, submit own resignation & self-assessment.
- **Restricted (`403 Forbidden`)**:
  - Cannot view or edit other employees' profiles, payslips, leave balances, attendance coordinates, assets, or performance reviews.
  - Cannot approve own leave or attendance adjustments (`403`), manage departments/settings/recruitment/biometrics/reports/audit logs (`403`).

## 4. Security & Privilege Escalation Protections

1. **Immediate Session Invalidation (`User.tokenVersion`)**:
   - Every access JWT carries `tv` matching `User.tokenVersion`.
   - Changing a user's role, changing account status to `INACTIVE`/`LOCKED`, resetting a password, offboarding completion, or updating a role's permission matrix atomically increments `tokenVersion` and revokes active `RefreshToken` rows. Previously issued bearer tokens fail `JwtStrategy.validate()` with `401 Unauthorized` on the very next request.
2. **Self-Modification Prevention**:
   - Users cannot modify their own assigned role or deactivate their own account (`403 Forbidden`), even as `HR_ADMIN`.
3. **Last Active HR Admin Protection**:
   - `UsersService` blocks changing the role of, or deactivating/locking, the last remaining active user holding `HR_ADMIN` (`400 Bad Request`).
4. **UI & Route Defense-in-Depth**:
   - `apps/web/src/lib/permissions.ts` (`canAccessRoute`, `atLeastScope`) hides unauthorized sidebar sections/items (`apps/web/src/lib/nav.ts`) and blocks direct URL navigation inside `AppShell` with an explicit Access Restricted screen before protected views mount or execute privileged actions. All security boundaries remain strictly enforced by the NestJS API regardless of UI state.
5. **Sensitive Audit Redaction**:
   - `AuditLogsService` scrubs `password`, `passwordHash`, `secret`, `token`, `refreshToken`, `accessToken`, `bankAccountNumber`, `panNumber`, `aadhaar`, and full bank/credential payloads from all audit snapshots.

## 5. Migration & Rollback Strategy

- **Migration**: [`20261201213000_four_role_rbac/migration.sql`](file:///C:/Users/reubx/Documents/HR%20Management/apps/api/prisma/migrations/20261201213000_four_role_rbac/migration.sql) snapshots pre-migration `Role` and `UserRole` state into `_rbac_migration_backup_20261201`, maps legacy roles cleanly (`SUPER_ADMIN` / `HR_EXECUTIVE` → `HR_ADMIN`; `FINANCE_ADMIN` → `FINANCE`; `DEPARTMENT_MANAGER` / `TEAM_LEADER` → `MANAGER`; `EMPLOYEE` → `EMPLOYEE`), preserves all existing `User` and `Employee` records non-destructively, enforces `UserRole_userId_key`, and adds `User.tokenVersion` and `CompanySetting.financeCanFinalizePayroll`.
- **Rollback**: Execute [`FOUR_ROLE_RBAC_ROLLBACK.sql`](file:///C:/Users/reubx/Documents/HR%20Management/docs/security/FOUR_ROLE_RBAC_ROLLBACK.sql) within PostgreSQL to drop the unique user-role index and restore pre-migration `Role` / `UserRole` rows from `_rbac_migration_backup_20261201` if a rollback is ever required before dropping backup snapshots.
