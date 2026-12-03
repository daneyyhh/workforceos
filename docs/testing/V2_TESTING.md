# WorkforceOS V2.0 Testing Strategy

## Test Suites
1. **Shared Utilities & Unit Tests (`apps/api/src/modules/workforce/workforce-v2.spec.ts`)**:
   - Haversine distance & geofence evaluation (`within 150m`, `outside 150m`, `consent required`, `WFH mode exempt`, `fallback regularization rejection`).
   - Attendance policy engine (`grace minutes`, `late arrival`, `overnight cross-midnight shift`, `flexible core window`, `excessive hours`, `holiday & weekly-off work`).
   - Shift scheduling engine (`calculateRestHoursBetweenShifts` overnight -> morning violation `< 11h`, overlapping assignments, approved leave block, holiday & unavailability warnings).
   - Biometric adapter unit verification (`ZktecoAdapter` & `EsslAdapter` payload parsing, invalid timestamp rejection, template rejection, AES-256-GCM credential encryption round-trip).
   - Overtime calculator (`daily & monthly cap checks`, `weekday 1.5x` vs `weekend/holiday 2.0x` weighted payroll hours).
2. **API Integration & Security Suite (`apps/api/test/workforce-v2.e2e-spec.ts`)**:
   - Location check-in/out lifecycle (`VERIFIED` within HQ 150m vs `OUTSIDE_GEOFENCE` -> `AttendanceAnomaly` creation + review).
   - Location history RBAC isolation (plain `EMPLOYEE` receives `403` attempting to read another user's coordinates).
   - Biometric device registration (credentials masked), mapping, manual JSON batch sync, and replay/duplicate punch deduplication.
   - Shift bulk assignment conflict rejection (approved leave / overlap / rest violation) and shift swap creation/approval.
   - Dual-stage overtime workflow (`EMPLOYEE` submit -> `MANAGER` manager-approve -> `HR_ADMIN` hr-approve -> Payroll preview includes OT -> `HR_ADMIN` payroll finalize locks `OvertimeRecord` `isPaid: true` -> second payroll run does NOT double pay).
3. **Browser UI E2E Suite (`apps/web/e2e/workforce-v2.spec.ts`)**:
   - Employee `/my-attendance` consent + work-mode UX and persistence.
   - Admin/HR navigation and interactive workflows across `/workforce/dashboard`, `/attendance/locations`, `/attendance/biometrics`, `/attendance/anomalies`, `/shifts/schedule`, `/shifts/swaps`, `/workforce/availability`, and `/overtime` with reload verification and zero uncaught page errors.
