# WorkforceOS Deployment, Staging/Production Checklist & Backup Guide

## 1. Environment Separation (Development / Staging / Production)

WorkforceOS relies strictly on environment variables (`apps/api/.env` and root `.env` — see `.env.example` for full keys):

| Variable | Development | Staging / Production |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` |
| `DATABASE_URL` | Local PostgreSQL 16 | Managed PostgreSQL 16 (TLS recommended, `?sslmode=require`) |
| `QUEUE_MODE` | `sync` | `bullmq` (backed by Redis 7) |
| `STORAGE_MODE` | `local-private` | `s3` (AWS S3 or MinIO with private bucket & KMS/SSE) |
| `MAIL_MODE` | `log` (no SMTP claimed delivered) | `smtp` (real SMTP transport; sets confirmed `providerMessageId` + `sentAt`) |
| `SEED_DEMO_DATA` | `true` | `false` (provisions initial HR Admin via `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` / `DOCUMENT_SIGNING_SECRET` | Local 64-char dev keys | Unique cryptographically random >= 64-char secrets per environment |

> **Important Security Note**: Never enable `SEED_DEMO_DATA=true` in production. All API authentication uses HttpOnly cookies + Bearer tokens with `tokenVersion` revocation, refresh token rotation, and account lockout after consecutive failed login attempts.

---

## 2. Database Migration & Startup Sequence

```bash
pnpm --filter @workforceos/shared build
pnpm --filter @workforceos/api prisma:deploy
pnpm --filter @workforceos/api prisma:generate
pnpm --filter @workforceos/api prisma:seed
pnpm --filter @workforceos/api build
pnpm --filter @workforceos/web build
```

Docker Compose multi-service orchestration (PostgreSQL 16 + Redis 7 + MinIO + Mailpit + API + Web) is provided in `docker-compose.yml`.

---

## 3. Automated Database Backups & Restore Verification

- **Create a compressed SQL dump** (`backups/workforceos-<timestamp>.sql`):
  ```powershell
  ./scripts/backup-db.ps1
  ```
- **Verify backup integrity via isolated scratch database restore** (creates a temporary database, restores dump, asserts table/row integrity for `User`, `Employee`, `PayrollRun`, `Payslip`, `Client`, and drops the scratch DB safely):
  ```powershell
  ./scripts/verify-backup-restore.ps1
  ```

---

## 4. Health & Readiness Verification

- `GET /api/v1/health` checks live API readiness and PostgreSQL database connectivity (`SELECT 1`).
- `/settings/health` in the UI displays live system health, database status, queue/mail/storage configuration, and audit status to HR Admins.
