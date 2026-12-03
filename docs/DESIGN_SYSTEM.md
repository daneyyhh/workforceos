# WorkforceOS V1.0 — Design System

## Visual Direction
**Modern minimal enterprise** software emphasizing operational clarity, predictable density, and restraint.

## Color Tokens
- **Primary**: `#2563EB`
- **Background**: `#F8FAFC`
- **Surface**: `#FFFFFF`
- **Primary Text**: `#0F172A`
- **Secondary Text**: `#64748B`
- **Borders**: `#E2E8F0`
- **Success**: `#16A34A`
- **Warning**: `#D97706`
- **Danger**: `#DC2626`

## Layout & Component Standards
- Persistent collapsible sidebar adapted dynamically from user RBAC permissions (`apps/web/src/lib/nav.ts`).
- Sticky top header with global employee search, live unread notification popover, and account menu.
- Standardized primitives in `apps/web/src/components/ui/`: `DataTable` (pagination, skeleton loader, empty state, retryable error state), `PageHeader`, `StatCard`, `StatusBadge`, `ConfirmDialog` (replaces native browser `alert`/`confirm`), `Dialog`, `EntitySelect`, `FormGrid`, `Field`, and `ToastProvider`.
- Zero emojis as UI icons — uses `lucide-react` exclusively.
