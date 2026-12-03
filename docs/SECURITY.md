# WorkforceOS — Security Architecture

## Authentication
- Passwords hashed with `bcryptjs` (cost factor 10–12).
- Short-lived JWT access tokens (`15m`) embedding `tv` (`User.tokenVersion`) + rotated SHA-256 hashed refresh tokens stored in `RefreshToken` and delivered in `HttpOnly`, `SameSite=Lax` cookies.
- Account lockout (`5` consecutive failures → `15` minute lockout).
- Password reset tokens are cryptographically random (`32` bytes), stored hashed, single-use, and expire in 1 hour.
- Immediate session invalidation (`tokenVersion` increment + `RefreshToken` revocation) on role reassignment, user deactivation, password reset, offboarding completion, and role-permission matrix changes.

## Authorization (Four-Role Backend-Enforced RBAC)
- Four fixed roles: `HR_ADMIN`, `FINANCE`, `MANAGER`, `EMPLOYEE` with a single-role-per-user constraint (`UserRole.userId @unique`). See [RBAC.md](security/RBAC.md) for the full matrix and migration/rollback strategy.
- Every protected endpoint enforces `@RequirePermissions({ module, action })` / `@RequirePermission('module.action')` via `PermissionsGuard`.
- Hierarchical scope (`ALL`, `DEPARTMENT`, `TEAM`, `SELF`) is resolved server-side via `HierarchyScopeService` across reporting managers, headed departments, and led teams.
- Field-level & workflow protection:
  - Self-escalation / self-deactivation blocked (`403`) and last active `HR_ADMIN` protected against removal or deactivation (`400`).
  - Employees cannot read other employees' profiles, salary assignments, bank accounts, PAN, or payslips, or approve own leave/attendance adjustments.
  - Finance accesses payroll, statutory rules, FnF settlements, and financial reports without unrestricted HR/personal/recruitment access, and cannot finalize payroll by default (`CompanySetting.financeCanFinalizePayroll = false`).
  - `PerformanceReview.confidentialNotes` is stripped for the reviewed employee, and non-HR roles cannot download confidential documents (`isConfidential = true`).

## File & Document Security
- Magic-byte signature verification for PDF, PNG, JPEG, and DOCX uploads + 10 MB size cap.
- Private S3-compatible bucket (or non-public local root `.local-storage/` in dev) — zero permanent public URLs.
- Short-lived signed URLs (`SIGNED_URL_TTL_SECONDS`, default 300s) verified via AWS S3 presigner or timing-safe HMAC-SHA256 tokens.

## Audit Integrity
- `AuditLogsService` automatically redacts keys matching `password`, `passwordHash`, `secret`, `token`, `refreshToken`, `accessToken`, `bankAccountNumber`, `panNumber`, `aadhaar`.
- `AuditLog` has no update or delete REST endpoints; log visibility is restricted to `HR_ADMIN` (full) and `FINANCE` (financial entity types only).
