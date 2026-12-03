import {
  AnomalySeverity,
  AnomalyStatus,
  AnomalyType,
  AvailabilityStatus,
  AvailabilityType,
  BiometricProviderType,
  BiometricSyncStatus,
  OvertimeCategory,
  OvertimeStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  PrismaClient,
  ShiftPatternType,
} from '@prisma/client';
import { encryptCredentials } from '../src/common/security/credential-crypto';

const V2_MODULE_ACTIONS: Array<{ module: string; action: PermissionAction; description: string }> = [
  { module: 'overtime', action: PermissionAction.CREATE, description: 'Submit overtime requests' },
  { module: 'overtime', action: PermissionAction.READ, description: 'View overtime requests & records' },
  { module: 'overtime', action: PermissionAction.UPDATE, description: 'Modify overtime entries' },
  { module: 'overtime', action: PermissionAction.APPROVE, description: 'Approve overtime requests' },
  { module: 'overtime', action: PermissionAction.REJECT, description: 'Reject overtime requests' },
  { module: 'overtime', action: PermissionAction.EXPORT, description: 'Export overtime reports' },
  { module: 'biometrics', action: PermissionAction.CREATE, description: 'Register biometric devices & mappings' },
  { module: 'biometrics', action: PermissionAction.READ, description: 'View biometric devices & sync logs' },
  { module: 'biometrics', action: PermissionAction.UPDATE, description: 'Update biometric device configuration' },
  { module: 'biometrics', action: PermissionAction.DELETE, description: 'Deactivate biometric devices' },
  { module: 'biometrics', action: PermissionAction.PROCESS, description: 'Trigger biometric synchronization' },
  { module: 'workforce', action: PermissionAction.CREATE, description: 'Create availability, swaps & workforce policies' },
  { module: 'workforce', action: PermissionAction.READ, description: 'View workforce analytics & availability' },
  { module: 'workforce', action: PermissionAction.UPDATE, description: 'Update workforce & geofence policies' },
  { module: 'workforce', action: PermissionAction.APPROVE, description: 'Approve shift swaps, availability & anomaly reviews' },
  { module: 'workforce', action: PermissionAction.REJECT, description: 'Reject shift swaps or availability requests' },
];

const ROLE_V2_GRANTS: Record<string, Array<{ module: string; action: PermissionAction; scope: PermissionScope }>> = {
  HR_ADMIN: V2_MODULE_ACTIONS.map((p) => ({
    module: p.module,
    action: p.action,
    scope: PermissionScope.ALL,
  })),
  FINANCE: [
    { module: 'overtime', action: PermissionAction.READ, scope: PermissionScope.ALL },
    { module: 'overtime', action: PermissionAction.EXPORT, scope: PermissionScope.ALL },
    { module: 'workforce', action: PermissionAction.READ, scope: PermissionScope.ALL },
  ],
  MANAGER: [
    { module: 'overtime', action: PermissionAction.CREATE, scope: PermissionScope.SELF },
    { module: 'overtime', action: PermissionAction.READ, scope: PermissionScope.DEPARTMENT },
    { module: 'overtime', action: PermissionAction.APPROVE, scope: PermissionScope.DEPARTMENT },
    { module: 'overtime', action: PermissionAction.REJECT, scope: PermissionScope.DEPARTMENT },
    { module: 'workforce', action: PermissionAction.CREATE, scope: PermissionScope.SELF },
    { module: 'workforce', action: PermissionAction.READ, scope: PermissionScope.DEPARTMENT },
    { module: 'workforce', action: PermissionAction.APPROVE, scope: PermissionScope.DEPARTMENT },
    { module: 'workforce', action: PermissionAction.REJECT, scope: PermissionScope.DEPARTMENT },
  ],
  EMPLOYEE: [
    { module: 'overtime', action: PermissionAction.CREATE, scope: PermissionScope.SELF },
    { module: 'overtime', action: PermissionAction.READ, scope: PermissionScope.SELF },
    { module: 'workforce', action: PermissionAction.CREATE, scope: PermissionScope.SELF },
    { module: 'workforce', action: PermissionAction.READ, scope: PermissionScope.SELF },
    { module: 'workforce', action: PermissionAction.UPDATE, scope: PermissionScope.SELF },
  ],
};

export async function seedV2(prisma: PrismaClient) {
  // 1. V2.0 Permissions & Role Grants
  const permIdByKey = new Map<string, string>();
  for (const p of V2_MODULE_ACTIONS) {
    const rec = await prisma.permission.upsert({
      where: { module_action: { module: p.module, action: p.action } },
      update: { description: p.description },
      create: p,
    });
    permIdByKey.set(`${p.module}:${p.action}`, rec.id);
  }

  for (const [roleCode, grants] of Object.entries(ROLE_V2_GRANTS)) {
    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) continue;
    const desiredIds: string[] = [];
    for (const grant of grants) {
      const permId = permIdByKey.get(`${grant.module}:${grant.action}`);
      if (!permId) continue;
      desiredIds.push(permId);
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: { scope: grant.scope },
        create: { roleId: role.id, permissionId: permId, scope: grant.scope },
      });
    }
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permission: { module: { in: ['overtime', 'biometrics', 'workforce'] } },
        permissionId: { notIn: desiredIds },
      },
    });
  }

  // Ensure MANAGER can also approve shift swaps within their department hierarchy
  const mgrRole = await prisma.role.findUnique({ where: { code: 'MANAGER' } });
  const shiftsApprovePerm = await prisma.permission.findUnique({
    where: { module_action: { module: 'shifts', action: PermissionAction.APPROVE } },
  });
  if (mgrRole && shiftsApprovePerm) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: mgrRole.id, permissionId: shiftsApprovePerm.id } },
      update: { scope: PermissionScope.DEPARTMENT },
      create: { roleId: mgrRole.id, permissionId: shiftsApprovePerm.id, scope: PermissionScope.DEPARTMENT },
    });
  }

  // 2. Office Locations & Geofences
  const hqLocation = await prisma.officeLocation.upsert({
    where: { code: 'HQ-BLR' },
    update: {
      name: 'Bengaluru HQ — Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      defaultRadiusMeters: 150,
      isActive: true,
    },
    create: {
      code: 'HQ-BLR',
      name: 'Bengaluru HQ — Indiranagar',
      addressLine1: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: new Prisma.Decimal('12.9718915'),
      longitude: new Prisma.Decimal('77.6411545'),
      defaultRadiusMeters: 150,
      timezone: 'Asia/Kolkata',
      isActive: true,
    },
  });

  const mumLocation = await prisma.officeLocation.upsert({
    where: { code: 'OFF-MUM' },
    update: {
      name: 'Mumbai Regional Hub — BKC',
      city: 'Mumbai',
      state: 'Maharashtra',
      defaultRadiusMeters: 200,
      isActive: true,
    },
    create: {
      code: 'OFF-MUM',
      name: 'Mumbai Regional Hub — BKC',
      addressLine1: 'G Block, Bandra Kurla Complex',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      latitude: new Prisma.Decimal('19.0652790'),
      longitude: new Prisma.Decimal('72.8673760'),
      defaultRadiusMeters: 200,
      timezone: 'Asia/Kolkata',
      isActive: true,
    },
  });

  const existingHqPolicy = await prisma.geofencePolicy.findFirst({
    where: { officeLocationId: hqLocation.id, departmentId: null },
  });
  if (!existingHqPolicy) {
    await prisma.geofencePolicy.create({
      data: {
        name: 'Bengaluru HQ 150m Standard Geofence',
        officeLocationId: hqLocation.id,
        radiusMeters: 150,
        allowedModes: ['OFFICE', 'HYBRID', 'WFH', 'FIELD', 'CLIENT_SITE'],
        requireGeofenceForOffice: true,
        allowOutsideWithReason: true,
        allowFallbackRegularization: true,
        isActive: true,
      },
    });
  }

  const existingMumPolicy = await prisma.geofencePolicy.findFirst({
    where: { officeLocationId: mumLocation.id, departmentId: null },
  });
  if (!existingMumPolicy) {
    await prisma.geofencePolicy.create({
      data: {
        name: 'Mumbai BKC 200m Standard Geofence',
        officeLocationId: mumLocation.id,
        radiusMeters: 200,
        allowedModes: ['OFFICE', 'HYBRID', 'WFH', 'FIELD', 'CLIENT_SITE'],
        requireGeofenceForOffice: true,
        allowOutsideWithReason: true,
        allowFallbackRegularization: true,
        isActive: true,
      },
    });
  }

  // 3. Global Workforce Policy
  const existingGlobalPolicy = await prisma.workforcePolicy.findFirst({
    where: { departmentId: null },
  });
  if (!existingGlobalPolicy) {
    await prisma.workforcePolicy.create({
      data: {
        name: 'Default Enterprise Workforce Policy (IST)',
        departmentId: null,
        officeStartTime: '09:30',
        officeEndTime: '18:30',
        graceMinutesLate: 15,
        graceMinutesEarly: 10,
        halfDayMinutes: 240,
        fullDayMinutes: 480,
        breakExpectedMinutes: 60,
        minRestHoursBetweenShifts: 11,
        overtimeThresholdMinutes: 540,
        maxDailyOvertimeMinutes: 240,
        maxMonthlyOvertimeMinutes: 3000,
        defaultOvertimeMultiplier: new Prisma.Decimal('1.50'),
        holidayOvertimeMultiplier: new Prisma.Decimal('2.00'),
        weekendOvertimeMultiplier: new Prisma.Decimal('2.00'),
        requireDualOvertimeApproval: true,
        allowWfhMode: true,
        allowFieldMode: true,
        allowClientSiteMode: true,
        requireLocationForOfficeCheckIn: true,
        locationRetentionDays: 180,
        repeatedLateThresholdPer30Days: 3,
        excessiveHoursThresholdMinutes: 720,
        isActive: true,
      },
    });
  }

  // 4. Shift Patterns & V2.0 Shifts
  const allShifts = await prisma.shift.findMany({ orderBy: { code: 'asc' } });
  const dayShift = allShifts[0];
  const nightShift = allShifts.find((s) => s.isOvernight) ?? allShifts[1];

  const fixedPattern = await prisma.shiftPattern.upsert({
    where: { code: 'PAT-FIXED' },
    update: {},
    create: {
      code: 'PAT-FIXED',
      name: 'Standard Office Fixed Pattern',
      patternType: ShiftPatternType.FIXED,
      description: 'Mon-Fri fixed daytime core schedule with 11h minimum rest window.',
      minStaffPerShift: 2,
      minRestHours: 11,
      shiftSequenceIds: dayShift ? [dayShift.id] : [],
      isActive: true,
    },
  });

  await prisma.shiftPattern.upsert({
    where: { code: 'PAT-ROT' },
    update: {},
    create: {
      code: 'PAT-ROT',
      name: 'Operations Weekly Rotation Pattern',
      patternType: ShiftPatternType.ROTATIONAL,
      description: 'Weekly rotational pattern across morning and evening/night coverage.',
      minStaffPerShift: 2,
      minRestHours: 11,
      rotationCycleDays: 7,
      shiftSequenceIds: dayShift && nightShift ? [dayShift.id, nightShift.id] : [],
      isActive: true,
    },
  });

  await prisma.shiftPattern.upsert({
    where: { code: 'PAT-SPLIT' },
    update: {},
    create: {
      code: 'PAT-SPLIT',
      name: 'Split Peak Coverage Pattern',
      patternType: ShiftPatternType.SPLIT,
      description: 'Morning + Evening customer support split windows.',
      minStaffPerShift: 1,
      minRestHours: 11,
      splitSegments: [
        { start: '09:00', end: '13:00' },
        { start: '16:00', end: '20:00' },
      ],
      shiftSequenceIds: [],
      isActive: true,
    },
  });

  const flexShift = await prisma.shift.upsert({
    where: { code: 'FLEX-DAY' },
    update: { patternId: fixedPattern.id },
    create: {
      code: 'FLEX-DAY',
      name: 'Flexible Core Shift',
      startTime: '10:00',
      endTime: '19:00',
      shiftType: ShiftPatternType.FLEXIBLE,
      flexCoreStart: '11:00',
      flexCoreEnd: '16:00',
      isOvernight: false,
      breakDurationMinutes: 60,
      graceMinutesLate: 30,
      graceMinutesEarly: 15,
      minFullDayMinutes: 480,
      minHalfDayMinutes: 240,
      minRestHoursBefore: 11,
      patternId: fixedPattern.id,
      weeklyOffDays: [0, 6],
      isActive: true,
    },
  });

  await prisma.shift.upsert({
    where: { code: 'SPLIT-OPS' },
    update: {},
    create: {
      code: 'SPLIT-OPS',
      name: 'Split Operations Shift',
      startTime: '09:00',
      endTime: '13:00',
      splitSecondStart: '16:00',
      splitSecondEnd: '20:00',
      shiftType: ShiftPatternType.SPLIT,
      isOvernight: false,
      breakDurationMinutes: 180,
      graceMinutesLate: 15,
      graceMinutesEarly: 10,
      minFullDayMinutes: 450,
      minHalfDayMinutes: 240,
      minRestHoursBefore: 11,
      weeklyOffDays: [0, 6],
      isActive: true,
    },
  });

  // 5. Biometric Devices (Fixture Adapters — encrypted API credentials, zero templates stored)
  const zkDevice = await prisma.biometricDevice.upsert({
    where: { code: 'BIO-ZK-BLR-01' },
    update: { officeLocationId: hqLocation.id, isActive: true },
    create: {
      code: 'BIO-ZK-BLR-01',
      name: 'Bengaluru HQ Lobby Turnstile (ZKTeco Fixture)',
      provider: BiometricProviderType.ZKTECO,
      officeLocationId: hqLocation.id,
      serialNumber: 'ZKT-IND-2026-001',
      endpointUrl: 'fixture://zkteco/hq-turnstile',
      encryptedCredentials: encryptCredentials({
        apiKey: 'fixture-zkteco-api-token',
        deviceSecret: 'fixture-zkteco-secret',
      }),
      syncIntervalMinutes: 15,
      isActive: true,
      lastSyncStatus: BiometricSyncStatus.SUCCESS,
      lastSyncMessage: 'Initialized ZKTeco adapter fixture',
    },
  });

  await prisma.biometricDevice.upsert({
    where: { code: 'BIO-ESSL-BLR-02' },
    update: { officeLocationId: hqLocation.id, isActive: true },
    create: {
      code: 'BIO-ESSL-BLR-02',
      name: 'Bengaluru HQ Floor 3 Gate (eSSL Fixture)',
      provider: BiometricProviderType.ESSL,
      officeLocationId: hqLocation.id,
      serialNumber: 'ESSL-LAB-2026-002',
      endpointUrl: 'fixture://essl/floor-3',
      encryptedCredentials: encryptCredentials({
        username: 'essl_sync_service',
        apiKey: 'fixture-essl-api-key',
      }),
      syncIntervalMinutes: 30,
      isActive: true,
      lastSyncStatus: BiometricSyncStatus.SUCCESS,
      lastSyncMessage: 'Initialized eSSL adapter fixture',
    },
  });

  const sampleEmployees = await prisma.employee.findMany({
    where: { deletedAt: null },
    orderBy: { employeeCode: 'asc' },
    take: 6,
  });

  for (let i = 0; i < Math.min(3, sampleEmployees.length); i += 1) {
    const emp = sampleEmployees[sampleEmployees.length - 1 - i];
    await prisma.biometricDeviceMapping.upsert({
      where: { deviceId_employeeId: { deviceId: zkDevice.id, employeeId: emp.id } },
      update: {},
      create: {
        deviceId: zkDevice.id,
        employeeId: emp.id,
        deviceUserId: `ZK${1001 + i}`,
        badgeNumber: `CARD-${emp.employeeCode}`,
        isActive: true,
      },
    });
  }

  // 6. Availability, Overtime & Anomaly Seed Samples
  const demoEmp =
    (await prisma.employee.findFirst({ where: { workEmail: 'employee@workforceos.in' } })) ??
    sampleEmployees[0];

  if (demoEmp) {
    const existingAvail = await prisma.employeeAvailability.findFirst({
      where: { employeeId: demoEmp.id },
    });
    if (!existingAvail) {
      await prisma.employeeAvailability.create({
        data: {
          employeeId: demoEmp.id,
          availabilityType: AvailabilityType.PREFERRED,
          dayOfWeek: 1,
          preferredStartTime: '09:30',
          preferredEndTime: '18:30',
          preferredShiftId: flexShift.id,
          reason: 'Prefer standard morning start on Mondays',
          status: AvailabilityStatus.APPROVED,
        },
      });
    }

    const workDate = new Date();
    workDate.setUTCDate(workDate.getUTCDate() - 2);
    workDate.setUTCHours(0, 0, 0, 0);

    const existingOt = await prisma.overtimeRequest.findFirst({
      where: { employeeId: demoEmp.id },
    });
    if (!existingOt) {
      const otReq = await prisma.overtimeRequest.create({
        data: {
          employeeId: demoEmp.id,
          workDate,
          startTime: '18:30',
          endTime: '20:30',
          requestedMinutes: 120,
          approvedMinutes: 120,
          category: OvertimeCategory.WEEKDAY,
          multiplier: new Prisma.Decimal('1.50'),
          reason: 'Production release validation support',
          status: OvertimeStatus.APPROVED,
        },
      });
      await prisma.overtimeRecord.create({
        data: {
          overtimeRequestId: otReq.id,
          employeeId: demoEmp.id,
          workDate,
          approvedMinutes: 120,
          approvedHours: new Prisma.Decimal('2.00'),
          category: OvertimeCategory.WEEKDAY,
          multiplier: new Prisma.Decimal('1.50'),
          effectivePayHours: new Prisma.Decimal('2.00'),
          isPaid: false,
        },
      });
    }

    const existingAnomaly = await prisma.attendanceAnomaly.findFirst({
      where: { employeeId: demoEmp.id },
    });
    if (!existingAnomaly) {
      await prisma.attendanceAnomaly.create({
        data: {
          employeeId: demoEmp.id,
          anomalyDate: workDate,
          anomalyType: AnomalyType.OUT_OF_GEOFENCE,
          severity: AnomalySeverity.MEDIUM,
          status: AnomalyStatus.OPEN,
          ruleCode: 'GEO_OUTSIDE_RADIUS',
          summary: 'Check-in recorded 320m from Bengaluru HQ (threshold 150m); awaiting HR verification.',
          details: { distanceMeters: 320, allowedRadiusMeters: 150, officeCode: 'HQ-BLR' },
        },
      });
    }
  }

  console.log('WorkforceOS V2.0 seed completed idempotently.');
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedV2(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Seed V2 failed:', err);
    process.exit(1);
  });
}
