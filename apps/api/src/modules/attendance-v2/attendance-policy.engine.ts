import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AttendanceMode,
  AttendanceStatus,
  GeolocationVerificationStatus,
} from '@prisma/client';
import {
  getMinutesInDay,
  isWithinGeofence,
  parseTimeToMinutes,
  toCompanyDateString,
} from '@workforceos/shared';

export interface PolicyShiftConfig {
  id?: string | null;
  code?: string;
  startTime: string;
  endTime: string;
  shiftType?: string;
  isOvernight: boolean;
  graceMinutesLate: number;
  graceMinutesEarly: number;
  minFullDayMinutes: number;
  minHalfDayMinutes: number;
  breakDurationMinutes: number;
  flexCoreStart?: string | null;
  flexCoreEnd?: string | null;
  splitSecondStart?: string | null;
  splitSecondEnd?: string | null;
  weeklyOffDays?: unknown;
}

export interface PolicyRulesConfig {
  officeStartTime: string;
  officeEndTime: string;
  graceMinutesLate: number;
  graceMinutesEarly: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  breakExpectedMinutes: number;
  overtimeThresholdMinutes: number;
  allowWfhMode: boolean;
  allowFieldMode: boolean;
  allowClientSiteMode: boolean;
  requireLocationForOfficeCheckIn: boolean;
  excessiveHoursThresholdMinutes: number;
}

export interface OfficeGeofenceInput {
  officeLocationId: string;
  officeName: string;
  officeLatitude: number;
  officeLongitude: number;
  radiusMeters: number;
  requireGeofenceForOffice: boolean;
  allowOutsideWithReason: boolean;
}

export interface LocationEvalInput {
  attendanceMode: AttendanceMode;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  consentGranted?: boolean;
  locationUnavailable?: boolean;
  reasonNote?: string | null;
  policy: PolicyRulesConfig;
  officeGeofence?: OfficeGeofenceInput | null;
}

export interface LocationEvalResult {
  verificationStatus: GeolocationVerificationStatus;
  distanceMeters: number | null;
  isAnomalyFlagged: boolean;
  anomalyReason?: string;
}

export interface MetricsEvalInput {
  checkInAt: Date;
  checkOutAt: Date | null;
  breakMinutes: number;
  shift: PolicyShiftConfig | null;
  policy: PolicyRulesConfig;
  isHoliday: boolean;
  isWeeklyOff: boolean;
  timeZone?: string;
}

export interface MetricsEvalResult {
  workedMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  isExcessiveHours: boolean;
  isShiftDeviation: boolean;
}

export function validateModeAllowance(mode: AttendanceMode, policy: PolicyRulesConfig) {
  if (mode === AttendanceMode.WFH && !policy.allowWfhMode) {
    throw new BadRequestException('Work-from-home attendance mode is disabled by company policy.');
  }
  if (mode === AttendanceMode.FIELD && !policy.allowFieldMode) {
    throw new BadRequestException('Field-work attendance mode is disabled by company policy.');
  }
  if (mode === AttendanceMode.CLIENT_SITE && !policy.allowClientSiteMode) {
    throw new BadRequestException('Client-site attendance mode is disabled by company policy.');
  }
}

export function evaluateLocationVerification(input: LocationEvalInput): LocationEvalResult {
  validateModeAllowance(input.attendanceMode, input.policy);

  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);

  if (hasCoords && !input.consentGranted) {
    throw new BadRequestException(
      'Explicit user consent is required to capture attendance location coordinates.',
    );
  }

  const isModeExempt =
    input.attendanceMode === AttendanceMode.WFH ||
    input.attendanceMode === AttendanceMode.FIELD ||
    input.attendanceMode === AttendanceMode.CLIENT_SITE;

  if (!hasCoords) {
    if (isModeExempt) {
      return {
        verificationStatus: GeolocationVerificationStatus.MODE_EXEMPT,
        distanceMeters: null,
        isAnomalyFlagged: false,
      };
    }

    const mustEnforceGeofence =
      input.policy.requireLocationForOfficeCheckIn &&
      (input.officeGeofence?.requireGeofenceForOffice ?? true);

    if (mustEnforceGeofence) {
      if (input.locationUnavailable && input.reasonNote && input.reasonNote.trim().length >= 5) {
        return {
          verificationStatus: GeolocationVerificationStatus.UNAVAILABLE,
          distanceMeters: null,
          isAnomalyFlagged: true,
          anomalyReason: 'Office location unavailable during check-in; fallback reason supplied.',
        };
      }
      throw new BadRequestException(
        'Location verification is required for office check-in. Grant location permission, select an authorized remote/hybrid work mode, or submit an attendance regularization request.',
      );
    }

    return {
      verificationStatus: input.locationUnavailable
        ? GeolocationVerificationStatus.PERMISSION_DENIED
        : GeolocationVerificationStatus.NOT_APPLICABLE,
      distanceMeters: null,
      isAnomalyFlagged: false,
    };
  }

  if (!input.officeGeofence) {
    return {
      verificationStatus: isModeExempt
        ? GeolocationVerificationStatus.MODE_EXEMPT
        : GeolocationVerificationStatus.NOT_APPLICABLE,
      distanceMeters: null,
      isAnomalyFlagged: false,
    };
  }

  const geoCheck = isWithinGeofence(
    input.latitude as number,
    input.longitude as number,
    input.officeGeofence.officeLatitude,
    input.officeGeofence.officeLongitude,
    input.officeGeofence.radiusMeters,
  );

  if (geoCheck.within) {
    return {
      verificationStatus: GeolocationVerificationStatus.VERIFIED,
      distanceMeters: geoCheck.distanceMeters,
      isAnomalyFlagged: false,
    };
  }

  if (isModeExempt) {
    return {
      verificationStatus: GeolocationVerificationStatus.MODE_EXEMPT,
      distanceMeters: geoCheck.distanceMeters,
      isAnomalyFlagged: false,
    };
  }

  // Outside geofence for OFFICE / HYBRID
  if (!input.officeGeofence.allowOutsideWithReason) {
    throw new BadRequestException(
      `Check-in blocked: you are ${geoCheck.distanceMeters}m from ${input.officeGeofence.officeName} (allowed radius: ${input.officeGeofence.radiusMeters}m). Switch to an authorized remote work mode or submit an attendance regularization request.`,
    );
  }

  if (input.officeGeofence.requireGeofenceForOffice && !input.reasonNote?.trim()) {
    throw new BadRequestException(
      `Outside authorized geofence (${geoCheck.distanceMeters}m vs ${input.officeGeofence.radiusMeters}m). Provide a reason note for HR review or use attendance regularization.`,
    );
  }

  return {
    verificationStatus: GeolocationVerificationStatus.OUTSIDE_GEOFENCE,
    distanceMeters: geoCheck.distanceMeters,
    isAnomalyFlagged: true,
    anomalyReason: `Checked in ${geoCheck.distanceMeters}m from ${input.officeGeofence.officeName} (limit ${input.officeGeofence.radiusMeters}m).`,
  };
}

export function evaluateAttendanceMetrics(input: MetricsEvalInput): MetricsEvalResult {
  const tz = input.timeZone || 'Asia/Kolkata';
  const shiftStartStr = input.shift?.startTime || input.policy.officeStartTime || '09:30';
  const shiftEndStr = input.shift?.endTime || input.policy.officeEndTime || '18:30';
  const shiftType = input.shift?.shiftType || 'FIXED';
  const isOvernight = input.shift?.isOvernight ?? false;

  const startMins = parseTimeToMinutes(shiftStartStr);
  const endMins = parseTimeToMinutes(shiftEndStr);
  const graceLate = input.shift?.graceMinutesLate ?? input.policy.graceMinutesLate ?? 15;
  const graceEarly = input.shift?.graceMinutesEarly ?? input.policy.graceMinutesEarly ?? 10;
  const minHalf = input.shift?.minHalfDayMinutes ?? input.policy.halfDayMinutes ?? 240;
  const minFull = input.shift?.minFullDayMinutes ?? input.policy.fullDayMinutes ?? 480;
  const otThreshold = input.policy.overtimeThresholdMinutes ?? Math.max(minFull + 60, 540);

  const checkInMins = getMinutesInDay(input.checkInAt, tz);
  let effectiveStartTarget = startMins;
  if (shiftType === 'FLEXIBLE' && input.shift?.flexCoreStart) {
    effectiveStartTarget = parseTimeToMinutes(input.shift.flexCoreStart);
  }

  let lateMinutes = 0;
  let isShiftDeviation = false;

  if (!input.isHoliday && !input.isWeeklyOff) {
    let diff = checkInMins - effectiveStartTarget;
    if (isOvernight && checkInMins < 360 && effectiveStartTarget > 1080) {
      diff = checkInMins + 1440 - effectiveStartTarget;
    }
    if (diff > graceLate) {
      lateMinutes = diff;
    }
    if (Math.abs(checkInMins - startMins) >= 120) {
      isShiftDeviation = true;
    }
  }

  if (!input.checkOutAt) {
    const status: AttendanceStatus = input.isHoliday
      ? AttendanceStatus.HOLIDAY
      : input.isWeeklyOff
        ? AttendanceStatus.WEEKLY_OFF
        : lateMinutes > 0
          ? AttendanceStatus.LATE
          : AttendanceStatus.PRESENT;

    return {
      workedMinutes: 0,
      lateMinutes,
      earlyDepartureMinutes: 0,
      overtimeMinutes: 0,
      status,
      isExcessiveHours: false,
      isShiftDeviation,
    };
  }

  const rawElapsed = Math.max(
    0,
    Math.round((input.checkOutAt.getTime() - input.checkInAt.getTime()) / 60000),
  );
  const workedMinutes = Math.max(0, rawElapsed - Math.max(0, input.breakMinutes));

  let earlyDepartureMinutes = 0;
  if (!input.isHoliday && !input.isWeeklyOff) {
    const outMins = getMinutesInDay(input.checkOutAt, tz);
    const sameCompanyDate =
      toCompanyDateString(input.checkOutAt, tz) === toCompanyDateString(input.checkInAt, tz);
    const targetEnd =
      shiftType === 'SPLIT' && input.shift?.splitSecondEnd
        ? parseTimeToMinutes(input.shift.splitSecondEnd)
        : endMins;

    if (isOvernight) {
      if (sameCompanyDate && outMins < targetEnd + 1440 - graceEarly && outMins > startMins) {
        earlyDepartureMinutes = Math.max(0, 1440 + targetEnd - outMins);
      } else if (!sameCompanyDate && outMins < targetEnd - graceEarly) {
        earlyDepartureMinutes = targetEnd - outMins;
      }
    } else if (sameCompanyDate && outMins < targetEnd - graceEarly) {
      earlyDepartureMinutes = targetEnd - outMins;
    }
  }

  const overtimeMinutes = Math.max(0, workedMinutes - otThreshold);
  const isExcessiveHours = workedMinutes > (input.policy.excessiveHoursThresholdMinutes ?? 720);

  let status: AttendanceStatus;
  if (input.isHoliday) {
    status = AttendanceStatus.HOLIDAY;
  } else if (input.isWeeklyOff) {
    status = AttendanceStatus.WEEKLY_OFF;
  } else if (workedMinutes < minHalf) {
    status = AttendanceStatus.HALF_DAY;
  } else if (workedMinutes < minFull) {
    status = AttendanceStatus.HALF_DAY;
  } else if (lateMinutes > 0) {
    status = AttendanceStatus.LATE;
  } else {
    status = AttendanceStatus.PRESENT;
  }

  return {
    workedMinutes,
    lateMinutes,
    earlyDepartureMinutes,
    overtimeMinutes,
    status,
    isExcessiveHours,
    isShiftDeviation,
  };
}

@Injectable()
export class AttendancePolicyEngine {
  evaluateLocation(input: LocationEvalInput): LocationEvalResult {
    return evaluateLocationVerification(input);
  }

  evaluateMetrics(input: MetricsEvalInput): MetricsEvalResult {
    return evaluateAttendanceMetrics(input);
  }
}
