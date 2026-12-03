# WorkforceOS — Enterprise HRMS

WorkforceOS is an enterprise Human Resource Management System (HRMS) built for Indian companies (`INR ₹`, `Asia/Kolkata`), unifying employee operations, geofence & biometric attendance, shift scheduling, leave management, decimal-exact Indian statutory payroll, talent acquisition, legal & privacy governance, and four-role RBAC.

## Architecture & Tech Stack

- **Frontend (`@workforceos/web`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Radix UI primitives, Lucide React, TanStack Query, React Hook Form, Zod, Recharts
- **Backend (`@workforceos/api`)**: NestJS 11, Express 5, Prisma ORM (`PostgreSQL`), `decimal.js`, PDFKit, Socket.IO, BullMQ / Redis, `@aws-sdk/client-s3`, `@nestjs/schedule`
- **Shared Package (`@workforceos/shared`)**: Shared TypeScript contracts, formatters, Zod schemas, and Indian statutory domain utilities
- **Testing & CI/CD**: Jest, Supertest, Playwright, Docker, Docker Compose, GitHub Actions, Vercel

## Quick Start (Local Development)

1. Install dependencies, build `@workforceos/shared`, and generate Prisma client:
   ```bash
   pnpm install
   pnpm --filter @workforceos/shared build
   pnpm --filter @workforceos/api prisma:generate
   ```
2. Start PostgreSQL (`docker compose up -d postgres redis minio` or embedded PostgreSQL):
   ```bash
   pnpm --filter @workforceos/api exec tsx scripts/start-postgres.ts
   ```
3. Run database migrations and seed data:
   ```bash
   pnpm --filter @workforceos/api prisma:deploy
   pnpm --filter @workforceos/api prisma:seed
   ```
4. Start API (`http://localhost:4000/api/v1`) and Web (`http://localhost:3000`):
   ```bash
   pnpm dev
   ```

- Web App: `http://localhost:3000`
- API Base: `http://localhost:4000/api/v1`
- OpenAPI Docs: `http://localhost:4000/api/docs`

## Four-Role RBAC Architecture

WorkforceOS enforces a strict four-role access control model across UI routes and API endpoints:

| Role | Demo Account (Local Seed Only) | Access Scope |
| :--- | :--- | :--- |
| **HR Admin** | `hr.admin@workforceos.in` | Full administrative access across all modules, governance, RBAC, and audit logs |
| **Finance** | `finance@workforceos.in` | Payroll runs, salary structures, statutory compliance, payslips, and client retainers |
| **Manager** | `manager@workforceos.in` | Team attendance, shift schedules, leave approvals, overtime, and performance reviews |
| **Employee** | `employee@workforceos.in` | Self-service check-in, leave requests, personal payslips, documents, and privacy requests |

> **Production Security**: Always set `SEED_DEMO_DATA=false` outside development and provision secrets via platform environment variables.

## Production Deployment Architecture

### 1. Frontend on Vercel (`apps/web`)
- **Root Directory**: `apps/web`
- **Framework Preset**: `Next.js`
- **Node.js Version**: `22.x`
- **Install Command**: `pnpm install --frozen-lockfile=false`
- **Build Command**: `pnpm --filter @workforceos/shared build && next build`
- **Required Vercel Environment Variables**:
  - `NEXT_PUBLIC_SITE_URL` — Primary canonical HTTPS URL (e.g., `https://workforceos.vercel.app` or custom domain)
  - `NEXT_PUBLIC_API_URL` — Public API base (`/api/v1` when proxied via `API_INTERNAL_URL`, or public API HTTPS URL)
  - `API_INTERNAL_URL` — Deployed NestJS backend origin for `/api/v1/*` rewrites (keeps `HttpOnly` auth cookies same-origin)
  - `NEXT_PUBLIC_WS_URL` — WebSocket origin for Socket.IO real-time updates (if enabled on backend)

### 2. Backend & Infrastructure (`apps/api`)
- Deploy `apps/api` using its production [Dockerfile](apps/api/Dockerfile) on a stateful container runtime (Railway, Render, Fly.io, AWS ECS/Cloud Run) to preserve Socket.IO WebSockets, `@nestjs/schedule` cron jobs, and BullMQ queue workers.
- Connect managed **PostgreSQL** (`DATABASE_URL`), optional **Redis** (`REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` when `QUEUE_MODE=bullmq`), **S3 / Cloudflare R2** (`STORAGE_MODE=s3`), and **SMTP** (`MAIL_MODE=smtp`), plus production secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DOCUMENT_SIGNING_SECRET`, `BIOMETRIC_ENCRYPTION_KEY`, `CORS_ORIGINS`, `APP_WEB_URL`).

## Verification Commands

```bash
pnpm typecheck
pnpm test
pnpm test:e2e:api
pnpm build
pnpm test:e2e:web
```

## Documentation

- [PRD](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Security](docs/SECURITY.md)
- [Deployment Checklist](docs/DEPLOYMENT.md)
- [Testing Guide](docs/TESTING.md)
- [Changelog](docs/CHANGELOG.md)
