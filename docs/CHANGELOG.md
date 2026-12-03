# Changelog

## [2.1.0] - 2026-12-01
### Changed & Added
- **Four-Role RBAC Architecture**: Consolidated WorkforceOS authorization into four canonical system roles (`HR_ADMIN`, `FINANCE`, `MANAGER`, `EMPLOYEE`) with database-level single-role-per-user enforcement (`UserRole.userId @unique`), non-destructive role migration, and documented rollback ([FOUR_ROLE_RBAC_ROLLBACK.sql](security/FOUR_ROLE_RBAC_ROLLBACK.sql)).
- **Immediate Session & Privilege Hardening**: Added `User.tokenVersion` JWT claim validation for instant session invalidation on role changes, deactivation, password resets, and permission matrix edits; enforced self-escalation/self-deactivation blocks and last-active-HR-Admin protection.
- **Separation of Financial & HR Duties**: Added configurable `CompanySetting.financeCanFinalizePayroll` (default `false`) separating Finance payroll calculation/payment execution from HR Admin payroll approval/finalization, plus scoped audit logs, document category guards, offboarding HR-vs-FnF separation, and role-scoped reports/dashboards.
- **Frontend Route & Navigation Guards**: Enforced `canAccessRoute` inside `AppShell`, single-role `Users` management with password reset and activity drawer, fixed 4-role `Roles & Permissions` matrix UI, and role-adapted navigation.

## [2.0.0] - 2026-12-01
### Added
- **Geolocation & Hybrid Attendance**: Added `OfficeLocation`, `GeofencePolicy`, `WorkforcePolicy`, `AttendanceGeolocation`, and immutable `AttendanceEvent` tracking with consent-gated check-in/out capture, Haversine distance verification, 5 work modes (`OFFICE`, `WFH`, `HYBRID`, `FIELD`, `CLIENT_SITE`), location history RBAC scoping, and retention expiry anonymization.
- **Attendance Policy & Anomaly Engines**: Implemented `AttendancePolicyEngine` (overnight, flexible, split shifts, breaks, holidays, weekly offs) and `AttendanceAnomalyService` with mandatory human review (`AttendanceAnomalyReview`).
- **Biometric Integration Framework**: Added adapter framework (`ZktecoAdapter`, `EsslAdapter`, `GenericBiometricAdapter`), AES-256-GCM encrypted device credentials, device-employee PIN mappings, replay/duplicate punch prevention, and synchronization audit logs (`/attendance/biometrics`).
- **Advanced Shift Scheduling & Availability**: Added `ShiftPattern` (`FIXED`, `ROTATIONAL`, `FLEXIBLE`, `NIGHT`, `SPLIT`), `ShiftSchedulingEngine` conflict/rest-hour/leave/holiday validator, bulk department assignment, 7-day coverage calendar, `ShiftSwapRequest` workflow (`/shifts/swaps`), and `EmployeeAvailability` management (`/workforce/availability`).
- **Overtime & Payroll Payout Lock**: Added `OvertimeRequest` and `OvertimeRecord` with daily/monthly caps, category multipliers, Manager -> HR dual approval (`/overtime`), and transactional payroll finalization locks (`isPaid`, `paidPayrollRunId`) to prevent duplicate overtime payouts.
- **Workforce Control & Manager Portals**: Added filterable Workforce Operations Dashboard (`/workforce/dashboard`), Manager Workforce Portal (`/workforce/manager`), upgraded Self-Service Attendance (`/my-attendance`), and IST scheduled tasks (`WorkforceScheduler`).
- **Documentation & Tests**: Added V2.0 architecture, security, integration, module, and testing docs alongside Jest unit tests, Supertest E2E tests, and Playwright UI E2E tests.

## [1.0.0] - 2026-12-01
### Added
- Complete monorepo foundation (`packages/shared`, `apps/api`, `apps/web`), Docker Compose stack, and GitHub Actions CI.
- PostgreSQL + Prisma relational schema across all 24 HRMS business domains with migrations and reference/demo seeds.
- JWT authentication with refresh token rotation, password reset, account lockout, and backend-enforced RBAC with scope resolution (`ALL`, `DEPARTMENT`, `TEAM`, `SELF`).
- Complete Core HR modules: Employees (10-tab profile, CSV import/export), Organization (interactive org chart with cycle prevention), Departments, Designations, Teams, Attendance (server-side timestamps, breaks, overnight shifts, adjustments), Shifts (rotating schedules), Holidays, and Leave (8 categories, idempotent ledger, multi-stage approvals).
- Transactional Indian Payroll Engine using `decimal.js` & PostgreSQL `NUMERIC(14,2)`, effective-dated statutory rules (EPF, ESI, PT, TDS), run locking, and PDF payslip streaming.
- Full Talent & Operations suite: Recruitment, Candidates (with Employee conversion), Interviews, Onboarding, Offboarding (asset clearance, FnF settlement, Experience/Relieving letters), Performance, Assets, Private Document Storage with signed URLs, Live Reports (CSV/PDF), Notifications, Audit Logs, and Settings.
- Modern minimal enterprise UI across 45+ App Router pages plus unit, Supertest API E2E, and Playwright E2E test suites.
