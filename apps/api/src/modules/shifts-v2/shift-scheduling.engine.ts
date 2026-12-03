import { Injectable } from '@nestjs/common';
import { parseTimeToMinutes } from '@workforceos/shared';

export type ConflictSeverity = 'BLOCKING' | 'WARNING';

export interface ScheduleConflict {
  type:
    | 'OVERLAPPING_SHIFT'
    | 'INSUFFICIENT_REST_HOURS'
    | 'APPROVED_LEAVE_CONFLICT'
    | 'UNAVAILABLE_PREFERENCE'
    | 'HOLIDAY_OVERLAP'
    | 'UNDERSTAFFING_RISK';
  severity: ConflictSeverity;
  employeeId: string;
  date?: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ShiftWindowSpec {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  minRestHoursBefore?: number;
}

export interface ExistingAssignmentSpec {
  id: string;
  shift: ShiftWindowSpec;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

/**
 * Calculates rest hours between a previous shift starting on day 0 and a next shift
 * starting `daysBetween` days later.
 */
export function calculateRestHoursBetweenShifts(
  prevEndTime: string,
  prevIsOvernight: boolean,
  nextStartTime: string,
  daysBetween: number,
): number {
  const prevEndMinutes = parseTimeToMinutes(prevEndTime) + (prevIsOvernight ? 1440 : 0);
  const nextStartMinutes = daysBetween * 1440 + parseTimeToMinutes(nextStartTime);
  const diffMins = nextStartMinutes - prevEndMinutes;
  return Math.round((diffMins / 60) * 100) / 100;
}

export function dateOnlyStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function rangesOverlap(
  aStart: Date,
  aEnd: Date | null,
  bStart: Date,
  bEnd: Date | null,
): boolean {
  const aS = aStart.getTime();
  const bS = bStart.getTime();
  const aE = aEnd ? aEnd.getTime() : Number.MAX_SAFE_INTEGER;
  const bE = bEnd ? bEnd.getTime() : Number.MAX_SAFE_INTEGER;
  return aS <= bE && bS <= aE;
}

@Injectable()
export class ShiftSchedulingEngine {
  evaluateAssignmentConflicts(params: {
    employeeId: string;
    targetShift: ShiftWindowSpec;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    minRestHours: number;
    existingAssignments: ExistingAssignmentSpec[];
    approvedLeaves: Array<{ startDate: Date; endDate: Date; leaveTypeName?: string }>;
    holidays: Array<{ date: Date; name: string }>;
    unavailabilities: Array<{ dayOfWeek: number | null; startDate: Date | null; endDate: Date | null; reason?: string | null }>;
  }): ScheduleConflict[] {
    const conflicts: ScheduleConflict[] = [];
    const targetTo = params.effectiveTo ?? new Date(params.effectiveFrom.getTime() + 14 * 86400000);

    // 1. Overlapping assignments & rest-hour gaps around start/end boundary
    for (const ex of params.existingAssignments) {
      if (rangesOverlap(params.effectiveFrom, params.effectiveTo, ex.effectiveFrom, ex.effectiveTo)) {
        conflicts.push({
          type: 'OVERLAPPING_SHIFT',
          severity: 'BLOCKING',
          employeeId: params.employeeId,
          date: dateOnlyStr(params.effectiveFrom),
          message: `Overlaps existing assignment "${ex.shift.name}" (${dateOnlyStr(ex.effectiveFrom)} to ${ex.effectiveTo ? dateOnlyStr(ex.effectiveTo) : 'ongoing'}).`,
          details: { existingAssignmentId: ex.id, existingShiftCode: ex.shift.code },
        });
      } else if (ex.effectiveTo) {
        const gapFromExEnd = Math.round(
          (params.effectiveFrom.getTime() - ex.effectiveTo.getTime()) / 86400000,
        );
        if (gapFromExEnd === 1) {
          const restHours = calculateRestHoursBetweenShifts(
            ex.shift.endTime,
            ex.shift.isOvernight,
            params.targetShift.startTime,
            1,
          );
          if (restHours < params.minRestHours) {
            conflicts.push({
              type: 'INSUFFICIENT_REST_HOURS',
              severity: 'BLOCKING',
              employeeId: params.employeeId,
              date: dateOnlyStr(params.effectiveFrom),
              message: `Only ${restHours}h rest after "${ex.shift.name}" (${ex.shift.endTime}) before "${params.targetShift.name}" (${params.targetShift.startTime}); minimum ${params.minRestHours}h required.`,
              details: { restHours, requiredHours: params.minRestHours },
            });
          }
        }
      }
    }

    // 2. Approved leaves overlap
    for (const lv of params.approvedLeaves) {
      if (rangesOverlap(params.effectiveFrom, targetTo, lv.startDate, lv.endDate)) {
        conflicts.push({
          type: 'APPROVED_LEAVE_CONFLICT',
          severity: 'BLOCKING',
          employeeId: params.employeeId,
          date: dateOnlyStr(lv.startDate),
          message: `Employee has approved leave (${lv.leaveTypeName ?? 'Leave'}) from ${dateOnlyStr(lv.startDate)} to ${dateOnlyStr(lv.endDate)}.`,
        });
      }
    }

    // 3. Holiday warnings
    for (const hol of params.holidays) {
      if (rangesOverlap(params.effectiveFrom, targetTo, hol.date, hol.date)) {
        conflicts.push({
          type: 'HOLIDAY_OVERLAP',
          severity: 'WARNING',
          employeeId: params.employeeId,
          date: dateOnlyStr(hol.date),
          message: `Schedule includes company holiday "${hol.name}" on ${dateOnlyStr(hol.date)}.`,
        });
      }
    }

    // 4. Unavailability windows
    for (const unav of params.unavailabilities) {
      if (unav.startDate && unav.endDate) {
        if (rangesOverlap(params.effectiveFrom, targetTo, unav.startDate, unav.endDate)) {
          conflicts.push({
            type: 'UNAVAILABLE_PREFERENCE',
            severity: 'WARNING',
            employeeId: params.employeeId,
            date: dateOnlyStr(unav.startDate),
            message: `Employee marked UNAVAILABLE between ${dateOnlyStr(unav.startDate)} and ${dateOnlyStr(unav.endDate)}${unav.reason ? `: ${unav.reason}` : ''}.`,
          });
        }
      } else if (unav.dayOfWeek !== null) {
        const checkLimit = new Date(
          Math.min(targetTo.getTime(), params.effectiveFrom.getTime() + 7 * 86400000),
        );
        for (
          let d = new Date(params.effectiveFrom);
          d <= checkLimit;
          d = new Date(d.getTime() + 86400000)
        ) {
          if (d.getUTCDay() === unav.dayOfWeek) {
            conflicts.push({
              type: 'UNAVAILABLE_PREFERENCE',
              severity: 'WARNING',
              employeeId: params.employeeId,
              date: dateOnlyStr(d),
              message: `Employee has recurring unavailability on weekday ${unav.dayOfWeek}.`,
            });
            break;
          }
        }
      }
    }

    return conflicts;
  }
}
