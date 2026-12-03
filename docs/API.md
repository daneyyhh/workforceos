# WorkforceOS V1.0 — REST & WebSocket API Reference

## Base URL & Interactive OpenAPI Spec
- **REST Base**: `/api/v1` (default `http://localhost:4000/api/v1`)
- **Swagger UI**: `http://localhost:4000/api/docs`
- **WebSocket**: Socket.IO namespace `/` authenticating JWT handshake `auth.token`

## Endpoint Groups
- `/auth`: `POST /login`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /me`
- `/users` & `/roles`: User management, role CRUD, permission matrix (`PUT /roles/:id/permissions`)
- `/employees`: Paginated search/filter/sort, `/employees/:id/tabs/:tab`, `/employees/import/csv`, `/employees/export/csv`, `/employees/:id/deactivate`
- `/departments`, `/designations`, `/organization`: Org overview, `/organization/chart`, `/organization/assign-manager`, `/organization/teams`
- `/attendance`, `/shifts`, `/holidays`: `/attendance/check-in`, `/check-out`, `/break/start`, `/break/end`, `/timesheet`, `/adjustments`, `/hr-adjust`, `/shifts/assign`, `/shifts/rotate`
- `/leave`: `/leave/types`, `/leave/policies`, `/leave/balances`, `/leave/calendar`, `/leave/requests` (`apply`, `approve`, `reject`, `cancel`), `/leave/accrual/run`
- `/payroll`: `/components`, `/structures`, `/statutory-rules`, `/assignments`, `/runs`, `/runs/:id/calculate`, `/approve`, `/finalize`, `/mark-paid`, `/payslips`, `/payslips/:id/pdf`
- `/recruitment`, `/candidates`, `/interviews`: Job openings, resume upload & signed URLs, pipeline stages, offers, `/candidates/:id/convert`
- `/onboarding` & `/offboarding`: Task checklists, probation confirmation, resignation, exit interview, asset clearance, FnF settlement, `/letters/:type` PDFs
- `/performance`: Scales, cycles, goals, self-assessments, manager reviews, finalization
- `/assets`: Categories, inventory, `/allocate`, `/allocations/:id/return`, `/transfer`, `/maintenance`
- `/documents`: Private `/upload`, `/documents/:id/download-url`, `/signed-download`, `/policies`, `/policies/:id/acknowledge`
- `/reports` & `/dashboard`: Live KPI aggregations & CSV/PDF exports
- `/notifications`, `/audit-logs`, `/settings`, `/health`
