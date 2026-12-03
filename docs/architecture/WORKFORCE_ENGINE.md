# Workforce Engine Architecture

## Design Goals
WorkforceOS V2.0 separates time, attendance, scheduling, overtime, and anomaly rules into deterministic domain engines so controllers stay thin and policies remain configurable in PostgreSQL.

## Core Engines & Modules

```
               +-------------------------------------------+
               |          Controllers (NestJS REST)        |
               | AttendanceV2 / ShiftsV2 / Biometrics /    |
               | Overtime / Workforce / Payroll            |
               +---------------------+---------------------+
                                     |
        +----------------------------+----------------------------+
        v                            v                            v
+------------------+      +----------------------+     +--------------------+
| AttendancePolicy |      | ShiftSchedulingEngine|     | OvertimeCalculator |
| Engine           |      | - Rest hour math     |     | - Caps & limits    |
| - Haversine geo  |      | - Overlap / leave    |     | - Multiplier math  |
| - Mode & grace   |      | - Avail / holiday    |     | - Payroll pay hrs  |
+--------+---------+      +----------+-----------+     +---------+----------+
         |                           |                           |
         v                           v                           v
+---------------------------------------------------------------------------+
|                     Unified Audit & Event Layer                           |
|  AttendanceRecord <-> AttendanceEvent <-> AttendanceAnomaly <-> Payroll   |
+---------------------------------------------------------------------------+
```

## Key Components
- **`AttendancePolicyEngine`** (`apps/api/src/modules/attendance-v2/attendance-policy.engine.ts`): Pure functions `evaluateLocationVerification` and `evaluateAttendanceMetrics` evaluate geofences, explicit consent, work modes, overnight shifts, flexible core windows, split shifts, breaks, holidays, and weekly offs.
- **`AttendanceAnomalyService`** (`apps/api/src/modules/attendance-v2/attendance-anomaly.service.ts`): Idempotent anomaly creation with deduplication per `(employeeId, anomalyDate, ruleCode)` and mandatory human review records (`AttendanceAnomalyReview`).
- **`ShiftSchedulingEngine`** (`apps/api/src/modules/shifts-v2/shift-scheduling.engine.ts`): Evaluates cross-midnight rest hours (`calculateRestHoursBetweenShifts`), overlapping date ranges, approved leaves, holidays, and unavailability preferences.
- **`WorkforceScheduler`** (`apps/api/src/modules/workforce/workforce.scheduler.ts`): Runs Asia/Kolkata `@Cron` jobs at 22:05 (Mon-Sat missing checkout scan) and 02:30 (expired geolocation coordinate anonymization).
