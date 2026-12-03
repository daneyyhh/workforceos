# Location Privacy & Biometric Data Protection

## Geolocation Privacy Controls
WorkforceOS enforces strict ethical and legal privacy boundaries around employee location:
1. **Explicit Check-In/Check-Out Capture Only**: Location is requested solely when the employee explicitly clicks Check In or Check Out in `/my-attendance`. There is no background polling, GPS streaming, or continuous tracking.
2. **Transparent Consent**: The employee UI displays a clear consent explanation before calling `navigator.geolocation.getCurrentPosition`, and backend `POST /api/v1/attendance/location-check-in` rejects GPS coordinates submitted with `consentGranted !== true`.
3. **Resilient Fallback Workflows**: Employees experiencing denied browser permissions or hardware issues can switch to authorized remote work modes or submit an Attendance Regularization request (`/attendance/adjustments`) without being permanently locked out of attendance correction.
4. **Least-Privilege Access (`GET /api/v1/attendance/location-history`)**: Employees with `SELF` scope are blocked (`403 Forbidden`) from querying other employees' location logs. Managers are constrained to their department/team hierarchy via `HierarchyScopeService`.
5. **Automated Coordinate Retention**: Every `AttendanceGeolocation` row records `expiresAt = capturedAt + WorkforcePolicy.locationRetentionDays` (default 180 days). Daily `@Cron` cleanup (`WorkforceScheduler.runGeolocationRetentionPurge`) and manual `POST /api/v1/attendance/location-history/purge-expired` null out `latitude`, `longitude`, and `accuracyMeters` once expired while retaining audit verification status.

## Biometric Security Controls
- Raw biometric templates (fingerprints, face vectors, iris scans) are rejected by `ZktecoAdapter`, `EsslAdapter`, and `GenericBiometricAdapter`.
- Integration credentials are encrypted using AES-256-GCM (`credential-crypto.ts`) and masked (`hasCredentials: true`) on read endpoints.
