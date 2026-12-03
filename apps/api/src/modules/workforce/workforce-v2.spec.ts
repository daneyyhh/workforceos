import { BadRequestException } from '@nestjs/common';
import { AttendanceMode, BiometricProviderType, GeolocationVerificationStatus, OvertimeCategory } from '@prisma/client';
import { isWithinGeofence } from '@workforceos/shared';
import { decryptCredentials, encryptCredentials } from '../../common/security/credential-crypto';
import {
  evaluateAttendanceMetrics,
  evaluateLocationVerification,
  PolicyRulesConfig,
} from '../attendance-v2/attendance-policy.engine';
import { EsslAdapter, ZktecoAdapter } from '../biometrics/biometric.adapter';
import {
  computeOvertimeMetrics,
  resolveCategoryMultiplier,
  validateOvertimeLimits,
} from '../overtime/overtime-calculator';
import {
  calculateRestHoursBetweenShifts,
  ShiftSchedulingEngine,
} from '../shifts-v2/shift-scheduling.engine';

const DEFAULT_POLICY: PolicyRulesConfig = {
  officeStartTime: '09:30',
  officeEndTime: '18:30',
  graceMinutesLate: 15,
  graceMinutesEarly: 10,
  halfDayMinutes: 240,
  fullDayMinutes: 480,
  breakExpectedMinutes: 60,
  overtimeThresholdMinutes: 540,
  allowWfhMode: true,
  allowFieldMode: true,
  allowClientSiteMode: true,
  requireLocationForOfficeCheckIn: true,
  excessiveHoursThresholdMinutes: 720,
};

describe('WorkforceOS V2.0 Engines Unit Suite', () => {
  describe('Geofencing & AttendancePolicyEngine', () => {
    it('verifies coordinates inside 150m HQ geofence and rejects outside under strict policy', () => {
      const hqLat = 12.9718915;
      const hqLon = 77.6411545;

      const inRadius = isWithinGeofence(12.9722, 77.6413, hqLat, hqLon, 150);
      expect(inRadius.within).toBe(true);
      expect(inRadius.distanceMeters).toBeLessThan(150);

      const verified = evaluateLocationVerification({
        attendanceMode: AttendanceMode.OFFICE,
        latitude: 12.9722,
        longitude: 77.6413,
        consentGranted: true,
        policy: DEFAULT_POLICY,
        officeGeofence: {
          officeLocationId: 'loc-1',
          officeName: 'Bengaluru HQ',
          officeLatitude: hqLat,
          officeLongitude: hqLon,
          radiusMeters: 150,
          requireGeofenceForOffice: true,
          allowOutsideWithReason: false,
        },
      });
      expect(verified.verificationStatus).toBe(GeolocationVerificationStatus.VERIFIED);
      expect(verified.isAnomalyFlagged).toBe(false);

      expect(() =>
        evaluateLocationVerification({
          attendanceMode: AttendanceMode.OFFICE,
          latitude: 12.985,
          longitude: 77.655,
          consentGranted: true,
          policy: DEFAULT_POLICY,
          officeGeofence: {
            officeLocationId: 'loc-1',
            officeName: 'Bengaluru HQ',
            officeLatitude: hqLat,
            officeLongitude: hqLon,
            radiusMeters: 150,
            requireGeofenceForOffice: true,
            allowOutsideWithReason: false,
          },
        }),
      ).toThrow(BadRequestException);
    });

    it('enforces explicit user consent when coordinates are supplied and flags outside with reason', () => {
      expect(() =>
        evaluateLocationVerification({
          attendanceMode: AttendanceMode.OFFICE,
          latitude: 12.972,
          longitude: 77.641,
          consentGranted: false,
          policy: DEFAULT_POLICY,
          officeGeofence: null,
        }),
      ).toThrow(BadRequestException);

      const flagged = evaluateLocationVerification({
        attendanceMode: AttendanceMode.OFFICE,
        latitude: 12.98,
        longitude: 77.65,
        consentGranted: true,
        reasonNote: 'Working at nearby client annex today',
        policy: DEFAULT_POLICY,
        officeGeofence: {
          officeLocationId: 'loc-1',
          officeName: 'Bengaluru HQ',
          officeLatitude: 12.9718915,
          officeLongitude: 77.6411545,
          radiusMeters: 150,
          requireGeofenceForOffice: true,
          allowOutsideWithReason: true,
        },
      });
      expect(flagged.verificationStatus).toBe(GeolocationVerificationStatus.OUTSIDE_GEOFENCE);
      expect(flagged.isAnomalyFlagged).toBe(true);

      const wfh = evaluateLocationVerification({
        attendanceMode: AttendanceMode.WFH,
        consentGranted: false,
        policy: DEFAULT_POLICY,
        officeGeofence: null,
      });
      expect(wfh.verificationStatus).toBe(GeolocationVerificationStatus.MODE_EXEMPT);
    });

    it('computes overnight shift metrics without false late penalty and flags excessive hours', () => {
      const checkInAt = new Date('2026-12-01T16:35:00.000Z'); // 22:05 IST
      const checkOutAt = new Date('2026-12-02T01:35:00.000Z'); // 07:05 IST (+1 day, 9h elapsed)
      const res = evaluateAttendanceMetrics({
        checkInAt,
        checkOutAt,
        breakMinutes: 30,
        shift: {
          startTime: '22:00',
          endTime: '07:00',
          isOvernight: true,
          graceMinutesLate: 15,
          graceMinutesEarly: 10,
          minFullDayMinutes: 480,
          minHalfDayMinutes: 240,
          breakDurationMinutes: 60,
        },
        policy: DEFAULT_POLICY,
        isHoliday: false,
        isWeeklyOff: false,
      });
      expect(res.workedMinutes).toBe(510);
      expect(res.lateMinutes).toBe(0);
      expect(res.status).toBe('PRESENT');

      const longShift = evaluateAttendanceMetrics({
        checkInAt: new Date('2026-12-01T03:30:00.000Z'), // 09:00 IST
        checkOutAt: new Date('2026-12-01T16:30:00.000Z'), // 22:00 IST (13h elapsed)
        breakMinutes: 30,
        shift: null,
        policy: DEFAULT_POLICY,
        isHoliday: false,
        isWeeklyOff: false,
      });
      expect(longShift.isExcessiveHours).toBe(true);
      expect(longShift.overtimeMinutes).toBe(210);
    });
  });

  describe('ShiftSchedulingEngine', () => {
    const engine = new ShiftSchedulingEngine();

    it('detects insufficient rest hours after overnight shift before next-day morning shift', () => {
      const restHours = calculateRestHoursBetweenShifts('07:00', true, '09:30', 1);
      expect(restHours).toBe(2.5);

      const conflicts = engine.evaluateAssignmentConflicts({
        employeeId: 'emp-1',
        targetShift: {
          id: 'shift-day',
          code: 'GEN',
          name: 'General Shift',
          startTime: '09:30',
          endTime: '18:30',
          isOvernight: false,
        },
        effectiveFrom: new Date('2026-12-10T00:00:00.000Z'),
        effectiveTo: new Date('2026-12-12T00:00:00.000Z'),
        minRestHours: 11,
        existingAssignments: [
          {
            id: 'assign-night',
            effectiveFrom: new Date('2026-12-07T00:00:00.000Z'),
            effectiveTo: new Date('2026-12-09T00:00:00.000Z'),
            shift: {
              id: 'shift-night',
              code: 'NGT',
              name: 'Night Shift',
              startTime: '22:00',
              endTime: '07:00',
              isOvernight: true,
            },
          },
        ],
        approvedLeaves: [
          {
            startDate: new Date('2026-12-11T00:00:00.000Z'),
            endDate: new Date('2026-12-11T00:00:00.000Z'),
            leaveTypeName: 'Casual Leave',
          },
        ],
        holidays: [],
        unavailabilities: [],
      });

      expect(conflicts.some((c) => c.type === 'INSUFFICIENT_REST_HOURS')).toBe(true);
      expect(conflicts.some((c) => c.type === 'APPROVED_LEAVE_CONFLICT')).toBe(true);
    });
  });

  describe('Biometric Adapters & Credential Encryption', () => {
    it('encrypts/decrypts credentials via AES-256-GCM and rejects biometric template payloads', async () => {
      const cipher = encryptCredentials({ apiKey: 'zk-secret-999', username: 'admin' });
      expect(cipher).not.toContain('zk-secret-999');
      expect(decryptCredentials(cipher)).toEqual({ apiKey: 'zk-secret-999', username: 'admin' });

      const zk = new ZktecoAdapter();
      expect(zk.provider).toBe(BiometricProviderType.ZKTECO);

      const parsed = await zk.parseEvents(
        { id: 'd1', code: 'ZK01', name: 'Gate', provider: 'ZKTECO', serialNumber: 'SN1', endpointUrl: null },
        {},
        {
          rawEvents: [
            { pin: 'ZK1001', checktime: '2026-12-01 09:32:00', status: 0, logid: 'L1' },
            { pin: 'ZK1001', checktime: '2026-12-01 18:40:00', status: 1, logid: 'L2' },
          ],
        },
      );
      expect(parsed).toHaveLength(2);
      expect(parsed[0].direction).toBe('IN');
      expect(parsed[1].direction).toBe('OUT');

      const essl = new EsslAdapter();
      await expect(
        essl.parseEvents(
          { id: 'd2', code: 'ES01', name: 'Gate2', provider: 'ESSL', serialNumber: 'SN2', endpointUrl: null },
          {},
          {
            rawEvents: [{ EmpCode: 'E1', LogDate: '2026-12-01 09:30:00', fingerprintTemplate: 'RAW' }],
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Overtime Calculator & Policy Caps', () => {
    it('validates daily/monthly limits and computes multiplier-weighted payroll hours', () => {
      expect(() =>
        validateOvertimeLimits({
          requestedMinutes: 300,
          existingMonthlyMinutes: 0,
          maxDailyMinutes: 240,
          maxMonthlyMinutes: 3000,
        }),
      ).toThrow(BadRequestException);

      const wkndMult = resolveCategoryMultiplier(OvertimeCategory.WEEKEND, {
        defaultOvertimeMultiplier: '1.50',
        holidayOvertimeMultiplier: '2.00',
        weekendOvertimeMultiplier: '2.00',
      });
      expect(wkndMult).toBe('2.00');

      const ot = computeOvertimeMetrics(120, wkndMult, 1.5);
      expect(ot.approvedHours).toBe('2.00');
      expect(ot.effectivePayHours).toBe('2.67');
    });
  });
});
