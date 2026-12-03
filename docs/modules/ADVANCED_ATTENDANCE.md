# Advanced Attendance & Geolocation Module

## Supported Work Modes
`WorkforcePolicy` allows organizations (globally or per department) to enable and regulate five attendance modes:
- `OFFICE`: Validates against configured `OfficeLocation` coordinates and active `GeofencePolicy` radius using the Haversine distance formula.
- `HYBRID`: Validates office coordinates when checking in physically, or permits policy-governed remote notes/exemptions.
- `WFH`: Work-from-home attendance mode (`MODE_EXEMPT` unless explicitly configured otherwise).
- `FIELD`: Field-work attendance with optional coordinate audit trail.
- `CLIENT_SITE`: Client-site attendance with reason/visit capture.

## Office Locations & Geofence Rules
- Multiple offices can be created via `POST /api/v1/attendance/locations` with coordinates (`latitude`, `longitude`) and default radius (`defaultRadiusMeters`, e.g., `150`m).
- `GeofencePolicy` rules can override radius per office/department and specify:
  - `requireGeofenceForOffice`: Require verification within radius for `OFFICE` punches.
  - `allowOutsideWithReason`: Allow outside-geofence punches with a mandatory reason note while flagging `OUTSIDE_GEOFENCE` and opening an HR `AttendanceAnomaly`.
  - When strict geofence blocks a check-in or browser GPS is denied, employees are guided to select an approved remote mode or submit an attendance regularization request (`/attendance/adjustments`).

## Rule Evaluation & Anomalies
- `AttendancePolicyEngine` evaluates grace periods, late minutes, early departure, break duration, overnight shifts, flexible core windows, split shifts, holidays, and weekly offs.
- Detected exceptions create `AttendanceAnomaly` rows (`MISSING_CHECKOUT`, `DUPLICATE_PUNCH`, `OUT_OF_GEOFENCE`, `EXCESSIVE_HOURS`, `SHIFT_DEVIATION`, `REPEATED_LATE`, `SUSPICIOUS_SYNC_BURST`) reviewed manually at `/attendance/anomalies`.
