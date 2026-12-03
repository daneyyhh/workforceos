import { BadRequestException } from '@nestjs/common';
import { OvertimeCategory } from '@prisma/client';
import Decimal from 'decimal.js';

export function resolveCategoryMultiplier(
  category: OvertimeCategory,
  policy: {
    defaultOvertimeMultiplier: number | string;
    holidayOvertimeMultiplier: number | string;
    weekendOvertimeMultiplier: number | string;
  },
): string {
  if (category === OvertimeCategory.HOLIDAY) {
    return new Decimal(policy.holidayOvertimeMultiplier || 2).toFixed(2);
  }
  if (category === OvertimeCategory.WEEKEND) {
    return new Decimal(policy.weekendOvertimeMultiplier || 2).toFixed(2);
  }
  return new Decimal(policy.defaultOvertimeMultiplier || 1.5).toFixed(2);
}

export function computeOvertimeMetrics(
  approvedMinutes: number,
  multiplier: number | string,
  basePayrollOtMultiplier = 1.5,
): { approvedHours: string; effectivePayHours: string } {
  if (approvedMinutes <= 0) {
    throw new BadRequestException('Approved overtime minutes must be greater than zero');
  }
  const mult = new Decimal(multiplier || 1.5);
  const hours = new Decimal(approvedMinutes).div(60).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const effective = hours
    .mul(mult)
    .div(new Decimal(basePayrollOtMultiplier))
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return {
    approvedHours: hours.toFixed(2),
    effectivePayHours: effective.toFixed(2),
  };
}

export function validateOvertimeLimits(params: {
  requestedMinutes: number;
  existingMonthlyMinutes: number;
  maxDailyMinutes: number;
  maxMonthlyMinutes: number;
}) {
  if (params.requestedMinutes <= 0) {
    throw new BadRequestException('Overtime duration must be positive');
  }
  if (params.requestedMinutes > params.maxDailyMinutes) {
    throw new BadRequestException(
      `Requested overtime (${params.requestedMinutes}m) exceeds daily policy cap of ${params.maxDailyMinutes}m.`,
    );
  }
  if (params.existingMonthlyMinutes + params.requestedMinutes > params.maxMonthlyMinutes) {
    throw new BadRequestException(
      `Monthly overtime limit (${params.maxMonthlyMinutes}m) would be exceeded (current month: ${params.existingMonthlyMinutes}m).`,
    );
  }
}
