# WorkforceOS V1.0 — System Architecture

## Architectural Style
WorkforceOS uses a **modular monolithic architecture** in a pnpm TypeScript monorepo:
- `packages/shared` (`@workforceos/shared`): Shared constants, `Decimal` INR helpers, `Asia/Kolkata` timezone helpers, Zod validation schemas, and API types.
- `apps/api` (`@workforceos/api`): NestJS REST + WebSocket backend organized into 24+ isolated domain modules (`auth`, `users`, `roles`, `employees`, `departments`, `designations`, `organization`, `attendance`, `shifts`, `holidays`, `leave`, `payroll`, `recruitment`, `candidates`, `interviews`, `onboarding`, `offboarding`, `performance`, `assets`, `documents`, `notifications`, `reports`, `dashboard`, `audit-logs`, `settings`, `health`).
- `apps/web` (`@workforceos/web`): Next.js 15 App Router frontend with React 19, Tailwind CSS, Radix UI primitives, TanStack Query, React Hook Form, Zod, and Recharts. Next.js proxies `/api/v1/*` to `apps/api`.

## Cross-Cutting Layers
1. **Global Security Guards**: `ThrottlerGuard` → `JwtAuthGuard` (with `@Public()` opt-out) → `PermissionsGuard` (`@RequirePermissions`), plus `HierarchyScopeService` resolving `ALL`, `DEPARTMENT`, `TEAM`, or `SELF` reporting scope.
2. **Consistent API Envelope**: `ResponseInterceptor` returns `{ success: true, data, meta?, timestamp }` (bypassed cleanly for `StreamableFile` PDF/CSV exports); `AllExceptionsFilter` maps HTTP & Prisma exceptions (`P2002`, `P2025`, `P2003`) to `{ success: false, error, timestamp, path }`.
3. **Storage & Queues**: `StorageService` supports AWS S3 / MinIO presigned URLs (`STORAGE_MODE=s3`) and HMAC-SHA256 signed private local streams (`STORAGE_MODE=local-private`). `NotificationsService` supports BullMQ + Redis (`QUEUE_MODE=bullmq`) and synchronous delivery (`QUEUE_MODE=sync`).
4. **Transactions**: Multi-record operations (employee onboarding, leave deductions/reversals, payroll finalization, asset custody) execute inside `prisma.$transaction`.
