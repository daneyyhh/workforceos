# Overtime & Payroll Integration

## Request & Approval Workflow
1. Employees submit requests via `POST /api/v1/overtime/requests` specifying `workDate`, time window or `requestedMinutes`, `category` (`WEEKDAY`, `WEEKEND`, `HOLIDAY`, `NIGHT`, `EMERGENCY`), and justification.
2. `validateOvertimeLimits` enforces `WorkforcePolicy.maxDailyOvertimeMinutes` and monthly cumulative `WorkforcePolicy.maxMonthlyOvertimeMinutes`.
3. `resolveCategoryMultiplier` assigns category multipliers from `WorkforcePolicy` (defaults: `1.50x` weekday, `2.00x` weekend, `2.00x` holiday).
4. **Dual Approval**:
   - Stage 1 (`POST /api/v1/overtime/requests/:id/manager-approve`): Manager approves within hierarchy scope; if `requireDualOvertimeApproval` is true, moves to `PENDING_HR`.
   - Stage 2 (`POST /api/v1/overtime/requests/:id/hr-approve`): HR finalizes approval, sets status to `APPROVED`, and atomically creates an immutable `OvertimeRecord` (`isPaid: false`, weighted `effectivePayHours = approvedHours * (multiplier / 1.50)`).

## Payroll Calculation & Duplicate Payout Prevention
- `PayrollService.calculatePreview` queries approved, unpaid `OvertimeRecord` rows inside `[run.periodStart, run.periodEnd]` (`OR: [{ isPaid: false }, { paidPayrollRunId: runId }]`).
- `PayrollService.finalizeRun` atomically locks included `OvertimeRecord` rows inside the finalization `$transaction`:
  - `isPaid: true`
  - `paidPayrollRunId: runId`
  - `payrollItemId: item.id`
  - `paidAt: now`
- Because future payroll runs query `isPaid: false`, finalized overtime hours cannot be compensated a second time.
