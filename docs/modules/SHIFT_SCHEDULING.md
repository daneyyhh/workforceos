# Advanced Shift Scheduling & Workforce Availability

## Shift Patterns & Shift Types
WorkforceOS V2.0 supports five scheduling models on `Shift` and `ShiftPattern`:
- `FIXED`: Standard fixed start/end schedule.
- `ROTATIONAL`: Automated recurring rotations (`POST /api/v1/shifts/rotate` & `PAT-ROT`).
- `FLEXIBLE`: Flexible window anchored around `flexCoreStart`–`flexCoreEnd`.
- `NIGHT`: Cross-midnight shifts (`isOvernight: true`) with cross-day rest-window validation.
- `SPLIT`: Multi-window shifts (`splitSecondStart` / `splitSecondEnd` & `splitSegments`).

## Conflict & Compliance Checks (`ShiftSchedulingEngine`)
Before saving bulk assignments (`POST /api/v1/shifts/bulk-assign`), `ShiftSchedulingEngine.evaluateAssignmentConflicts` checks:
1. Overlapping effective date ranges with existing assignments (`OVERLAPPING_SHIFT`).
2. Minimum rest gap between consecutive shifts (`INSUFFICIENT_REST_HOURS`), accurately spanning overnight ends into next-day starts.
3. Approved leaves (`APPROVED_LEAVE_CONFLICT`).
4. Holidays (`HOLIDAY_OVERLAP`, warning).
5. Employee availability entries marked `UNAVAILABLE` (`UNAVAILABLE_PREFERENCE`, warning).

## Staffing Calendar, Swaps & Availability
- **7-Day Staffing Calendar (`GET /api/v1/shifts/calendar`)**: Displays daily shift assignments alongside holidays, approved leaves, unavailability, and understaffing flags relative to `ShiftPattern.minStaffPerShift`.
- **Shift Swaps & Replacements (`/shifts/swaps`)**: Supports coworker target acceptance (`PENDING_TARGET` -> `PENDING_MANAGER`) or direct manager approval (`PENDING_MANAGER` -> `APPROVED`), creating single-day `EmployeeShiftAssignment` overrides transactionally.
- **Availability (`EmployeeAvailability`)**: Supports recurring weekday patterns (`dayOfWeek`), specific date ranges (`startDate..endDate`), preferred shifts, approval workflow, and department overview (`/workforce/availability`).
