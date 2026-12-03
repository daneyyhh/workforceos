# WorkforceOS V1.0 — Product Requirements Document (PRD)

## 1. Overview
**WorkforceOS** is a commercial-grade, single-company Human Resource Management System (HRMS) engineered for Indian enterprises (`INR ₹`, `Asia/Kolkata`, English).

## 2. Core Capabilities (V1.0)
- **Authentication & Granular RBAC**: Four canonical system roles (`HR_ADMIN`, `FINANCE`, `MANAGER`, `EMPLOYEE`) with single-role-per-user DB enforcement (`UserRole.userId @unique`), session versioning (`tokenVersion`), and configurable `module × action × scope (ALL | DEPARTMENT | TEAM | SELF)` permissions.
- **Employee Directory & 360° Profile**: Personal, employment, financial/bank, documents, attendance, leave, payroll, assets, performance, and activity history tabs with CSV bulk import/export.
- **Organization Structure**: Departments (with safe deletion/reassignment guard), Designations, Teams, and interactive Organization Chart with circular reporting prevention.
- **Attendance & Shifts**: Server-side timestamp check-in/out, breaks, grace periods, overnight shifts, holidays/weekly offs, monthly timesheets, correction requests, and rotating shift schedules.
- **Leave Management**: 8 leave categories (`CL`, `SL`, `EL`, `AL`, `LWP`, `ML`, `PL`, `CO`), policy rules, half-day leave, overlap prevention, Manager/HR approvals, idempotent ledger (`LeaveTransaction`), and monthly accruals.
- **Payroll & Statutory Compliance**: `Decimal` / PostgreSQL `NUMERIC(14,2)` arithmetic, effective-dated CTC structures, configurable statutory rules (EPF, ESI, PT, TDS New/Old regimes), preview → approve → finalize/lock → pay lifecycle, and secure PDF payslips.
- **Talent Lifecycle**: Job openings, candidate pipeline (`APPLIED` → `HIRED`), interview scheduling & feedback, offer generation, candidate-to-employee conversion, onboarding checklists + probation confirmation, offboarding + asset clearance + FnF settlement + experience/relieving letters.
- **Performance, Assets & Documents**: Rating scales, review cycles, KPI goals, confidential manager notes, asset custody tracking (concurrent double-allocation lock), and private object storage with magic-byte checks and short-lived signed download URLs.
- **Reports, Notifications & Audit Trail**: Live database reports (CSV/PDF/print), BullMQ/Redis + Socket.IO notifications, and immutable secret-redacted audit logs.
