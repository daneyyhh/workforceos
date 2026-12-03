# Biometric Attendance Integrations

## Adapter Pattern
All device vendor formats are isolated behind the `BiometricAdapter` interface in `apps/api/src/modules/biometrics/biometric.adapter.ts`:

- `ZktecoAdapter` (`ZKTECO`): Parses ZKTeco-formatted batch payloads (`pin`, `checktime`, `status`, `logid`), CSV streams, or deterministic fixture mode (`fixture://`) for integration testing.
- `EsslAdapter` (`ESSL`): Parses eSSL eTimeTrackLite-style payloads (`EmpCode`, `LogDate`, `Direction`, `LogId`) and CSV exports.
- `GenericBiometricAdapter` (`GENERIC_API`): Parses standard documented CSV/JSON feeds (`deviceUserId` / `employeeCode`, `timestamp`, `direction`, `externalEventId`).

## Security & Privacy Safeguards
- **No Biometric Templates Stored**: `assertSafePayload` explicitly rejects payloads containing keys resembling raw templates (`template`, `fingerprint`, `facevector`, `iris`, `biometricdata`). Only device user PINs/badges mapped via `BiometricDeviceMapping` and punch timestamps are stored.
- **Credential Encryption**: Device secrets/API keys are encrypted at rest with AES-256-GCM (`encryptCredentials` / `decryptCredentials` in `apps/api/src/common/security/credential-crypto.ts`) and never returned in API responses (`hasCredentials` boolean only).

## Replay Prevention & Synchronization
Each sync operation (`POST /api/v1/biometrics/devices/:id/sync`):
1. Rejects payloads when a device is inactive (`isActive: false`) or if payroll attendance is already locked (`isLocked: true`).
2. Deduplicates exact replays via PostgreSQL unique constraint `(biometricDeviceId, externalEventId)` on `AttendanceEvent`.
3. Suppresses near-simultaneous duplicate punches within 120 seconds for the same employee and raises a `DUPLICATE_PUNCH` anomaly.
4. Stores raw payloads cleanly on `AttendanceEvent.rawPayload` and sync counters (`totalFetched`, `ingestedCount`, `duplicateCount`, `unmappedCount`, `errorCount`) in `BiometricSyncLog`.
5. Updates the corresponding `AttendanceRecord` with `source: BIOMETRIC` and runs `AttendancePolicyEngine.evaluateMetrics`.
