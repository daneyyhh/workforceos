import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnomalySeverity,
  AnomalyType,
  AttendanceEventType,
  AttendanceMode,
  AttendanceSource,
  BiometricProviderType,
  BiometricSyncStatus,
  GeolocationVerificationStatus,
  Prisma,
} from '@prisma/client';
import { toCompanyDateString } from '@workforceos/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  decryptCredentials,
  encryptCredentials,
} from '../../common/security/credential-crypto';
import { AuthUserContext } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { AttendanceAnomalyService } from '../attendance-v2/attendance-anomaly.service';
import { AttendanceV2Service } from '../attendance-v2/attendance-v2.service';
import { AttendancePolicyEngine } from '../attendance-v2/attendance-policy.engine';
import { NotificationsService } from '../notifications/notifications.service';
import { BiometricAdapterRegistry } from './biometric.adapter';

@Injectable()
export class BiometricsService {
  private readonly registry = new BiometricAdapterRegistry();

  constructor(
    private readonly prisma: PrismaService,
    private readonly policyEngine: AttendancePolicyEngine,
    private readonly attendanceV2: AttendanceV2Service,
    private readonly anomalyService: AttendanceAnomalyService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private sanitizeDevice<T extends { encryptedCredentials?: string | null }>(device: T) {
    const { encryptedCredentials, ...rest } = device;
    return {
      ...rest,
      hasCredentials: Boolean(encryptedCredentials),
    };
  }

  async listDevices() {
    const rows = await this.prisma.biometricDevice.findMany({
      include: {
        officeLocation: { select: { id: true, code: true, name: true } },
        _count: { select: { mappings: true, syncLogs: true } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return rows.map((d) => this.sanitizeDevice(d));
  }

  async createDevice(
    dto: {
      code?: string;
      name: string;
      provider: BiometricProviderType;
      officeLocationId?: string;
      serialNumber?: string;
      endpointUrl?: string;
      credentials?: Record<string, unknown>;
      syncIntervalMinutes?: number;
    },
    actor: AuthUserContext,
  ) {
    const code = String(
      dto.code || `BIO-${Date.now().toString(36)}`,
    ).trim().toUpperCase();
    const dup = await this.prisma.biometricDevice.findUnique({ where: { code } });
    if (dup) throw new ConflictException(`Biometric device code ${code} already exists`);

    const encryptedCredentials = dto.credentials
      ? encryptCredentials(dto.credentials)
      : null;

    const created = await this.prisma.biometricDevice.create({
      data: {
        code,
        name: dto.name,
        provider: dto.provider,
        officeLocationId: dto.officeLocationId || null,
        serialNumber: dto.serialNumber ?? null,
        endpointUrl: dto.endpointUrl ?? null,
        encryptedCredentials,
        syncIntervalMinutes: dto.syncIntervalMinutes ?? 15,
        isActive: true,
      },
      include: { officeLocation: { select: { id: true, code: true, name: true } } },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'BIOMETRIC_DEVICE_CREATED',
      entityType: 'BiometricDevice',
      entityId: created.id,
      afterData: { code: created.code, name: created.name, provider: created.provider },
    });

    return this.sanitizeDevice(created);
  }

  async updateDevice(
    id: string,
    dto: {
      name?: string;
      officeLocationId?: string | null;
      serialNumber?: string;
      endpointUrl?: string;
      credentials?: Record<string, unknown>;
      syncIntervalMinutes?: number;
      isActive?: boolean;
    },
    actor: AuthUserContext,
  ) {
    const existing = await this.prisma.biometricDevice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Biometric device not found');

    const updated = await this.prisma.biometricDevice.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.officeLocationId !== undefined
          ? { officeLocationId: dto.officeLocationId || null }
          : {}),
        ...(dto.serialNumber !== undefined ? { serialNumber: dto.serialNumber } : {}),
        ...(dto.endpointUrl !== undefined ? { endpointUrl: dto.endpointUrl } : {}),
        ...(dto.credentials !== undefined
          ? { encryptedCredentials: encryptCredentials(dto.credentials) }
          : {}),
        ...(dto.syncIntervalMinutes !== undefined
          ? { syncIntervalMinutes: dto.syncIntervalMinutes }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: { officeLocation: { select: { id: true, code: true, name: true } } },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'BIOMETRIC_DEVICE_UPDATED',
      entityType: 'BiometricDevice',
      entityId: id,
      afterData: { name: updated.name, isActive: updated.isActive, credentialsUpdated: Boolean(dto.credentials) },
    });

    return this.sanitizeDevice(updated);
  }

  async deactivateDevice(id: string) {
    const existing = await this.prisma.biometricDevice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Biometric device not found');
    const updated = await this.prisma.biometricDevice.update({
      where: { id },
      data: { isActive: false },
    });
    return this.sanitizeDevice(updated);
  }

  async testConnection(id: string) {
    const device = await this.prisma.biometricDevice.findUnique({ where: { id } });
    if (!device) throw new NotFoundException('Biometric device not found');

    const creds = device.encryptedCredentials
      ? decryptCredentials(device.encryptedCredentials)
      : {};
    const adapter = this.registry.getAdapter(device.provider);
    return adapter.testConnection(device, creds);
  }

  async listMappings(deviceId: string) {
    const device = await this.prisma.biometricDevice.findUnique({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Biometric device not found');
    return this.prisma.biometricDeviceMapping.findMany({
      where: { deviceId },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: { deviceUserId: 'asc' },
    });
  }

  async upsertMapping(
    deviceId: string,
    dto: { employeeId: string; deviceUserId: string; badgeNumber?: string },
    actor: AuthUserContext,
  ) {
    const [device, employee] = await Promise.all([
      this.prisma.biometricDevice.findUnique({ where: { id: deviceId } }),
      this.prisma.employee.findUnique({ where: { id: dto.employeeId } }),
    ]);
    if (!device) throw new NotFoundException('Biometric device not found');
    if (!employee) throw new BadRequestException('Employee not found');

    const dupDeviceUser = await this.prisma.biometricDeviceMapping.findFirst({
      where: {
        deviceId,
        deviceUserId: dto.deviceUserId,
        employeeId: { not: dto.employeeId },
      },
    });
    if (dupDeviceUser) {
      throw new ConflictException(`Device user ID ${dto.deviceUserId} is already assigned to another employee`);
    }

    const mapping = await this.prisma.biometricDeviceMapping.upsert({
      where: { deviceId_employeeId: { deviceId, employeeId: dto.employeeId } },
      update: {
        deviceUserId: dto.deviceUserId.trim(),
        badgeNumber: dto.badgeNumber ?? null,
        isActive: true,
      },
      create: {
        deviceId,
        employeeId: dto.employeeId,
        deviceUserId: dto.deviceUserId.trim(),
        badgeNumber: dto.badgeNumber ?? null,
        isActive: true,
      },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'BIOMETRIC_MAPPING_SAVED',
      entityType: 'BiometricDeviceMapping',
      entityId: mapping.id,
      afterData: { deviceId, employeeId: dto.employeeId, deviceUserId: dto.deviceUserId },
    });

    return mapping;
  }

  async deleteMapping(mappingId: string) {
    const existing = await this.prisma.biometricDeviceMapping.findUnique({
      where: { id: mappingId },
    });
    if (!existing) throw new NotFoundException('Device mapping not found');
    return this.prisma.biometricDeviceMapping.delete({ where: { id: mappingId } });
  }

  async syncDevice(
    deviceId: string,
    dto?: {
      rawEvents?: Array<Record<string, unknown>>;
      csvPayload?: string;
      allowEmployeeCodeFallback?: boolean;
      triggerMode?: 'MANUAL' | 'SCHEDULED' | 'WEBHOOK';
    },
    actor?: AuthUserContext,
  ) {
    const device = await this.prisma.biometricDevice.findUnique({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Biometric device not found');
    if (!device.isActive) {
      throw new BadRequestException('Cannot synchronize an inactive biometric device');
    }

    const startedAt = new Date();
    const triggerMode = dto?.triggerMode ?? 'MANUAL';
    const adapter = this.registry.getAdapter(device.provider);
    const creds = device.encryptedCredentials
      ? decryptCredentials(device.encryptedCredentials)
      : {};

    let punches;
    try {
      punches = await adapter.parseEvents(device, creds, {
        rawEvents: dto?.rawEvents,
        csvPayload: dto?.csvPayload,
      });
    } catch (err: any) {
      const log = await this.prisma.biometricSyncLog.create({
        data: {
          deviceId,
          triggeredByUserId: actor?.userId ?? null,
          triggerMode,
          status: BiometricSyncStatus.FAILED,
          errorCount: 1,
          errorSummary: String(err?.message || 'Payload parse failure').slice(0, 950),
          startedAt,
          completedAt: new Date(),
        },
      });
      await this.prisma.biometricDevice.update({
        where: { id: deviceId },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus: BiometricSyncStatus.FAILED,
          lastSyncMessage: log.errorSummary,
        },
      });
      throw err;
    }

    const mappings = await this.prisma.biometricDeviceMapping.findMany({
      where: { deviceId, isActive: true },
      include: { employee: true },
    });
    const byDeviceUserId = new Map(mappings.map((m) => [m.deviceUserId, m.employee]));

    punches.sort((a, b) => a.eventTimestamp.getTime() - b.eventTimestamp.getTime());

    let ingestedCount = 0;
    let duplicateCount = 0;
    let unmappedCount = 0;
    let errorCount = 0;
    const errors: string[] = [];
    const burstCountByEmp = new Map<string, number>();

    for (const punch of punches) {
      let emp = byDeviceUserId.get(punch.deviceUserId);
      if (!emp && dto?.allowEmployeeCodeFallback) {
        emp =
          (await this.prisma.employee.findFirst({
            where: { employeeCode: punch.employeeCodeHint ?? punch.deviceUserId, deletedAt: null },
          })) ?? undefined;
      }

      if (!emp) {
        unmappedCount += 1;
        errors.push(`Unmapped deviceUserId=${punch.deviceUserId}`);
        continue;
      }

      // Check duplicate externalEventId
      const existingByExternal = await this.prisma.attendanceEvent.findUnique({
        where: {
          biometricDeviceId_externalEventId: {
            biometricDeviceId: deviceId,
            externalEventId: punch.externalEventId,
          },
        },
      });
      if (existingByExternal) {
        duplicateCount += 1;
        continue;
      }

      // Check duplicate punch within 120 seconds for same employee
      const nearWindowStart = new Date(punch.eventTimestamp.getTime() - 120 * 1000);
      const nearWindowEnd = new Date(punch.eventTimestamp.getTime() + 120 * 1000);
      const nearPunch = await this.prisma.attendanceEvent.findFirst({
        where: {
          employeeId: emp.id,
          source: AttendanceSource.BIOMETRIC,
          eventTimestamp: { gte: nearWindowStart, lte: nearWindowEnd },
        },
      });
      if (nearPunch) {
        duplicateCount += 1;
        const dateStr = toCompanyDateString(punch.eventTimestamp);
        await this.anomalyService.raiseAnomalyIfNew({
          employeeId: emp.id,
          anomalyDate: new Date(`${dateStr}T00:00:00.000Z`),
          anomalyType: AnomalyType.DUPLICATE_PUNCH,
          severity: AnomalySeverity.LOW,
          ruleCode: 'BIOMETRIC_DUPLICATE_PUNCH',
          summary: `Duplicate biometric punch ignored within 2 minutes of ${nearPunch.eventTimestamp.toISOString()}.`,
          details: { deviceCode: device.code, externalEventId: punch.externalEventId },
        });
        continue;
      }

      const attDateStr = toCompanyDateString(punch.eventTimestamp);
      const attDate = new Date(`${attDateStr}T00:00:00.000Z`);

      try {
        const [assignment, holiday, cs] = await Promise.all([
          this.prisma.employeeShiftAssignment.findFirst({
            where: {
              employeeId: emp.id,
              effectiveFrom: { lte: attDate },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: attDate } }],
            },
            include: { shift: true },
            orderBy: { effectiveFrom: 'desc' },
          }),
          this.prisma.holiday.findFirst({ where: { date: attDate, isActive: true } }),
          this.prisma.companySetting.findFirst(),
        ]);

        const policyCtx = await this.attendanceV2.resolvePolicyForDepartment(emp.departmentId);
        const existingRec = await this.prisma.attendanceRecord.findUnique({
          where: { employeeId_attendanceDate: { employeeId: emp.id, attendanceDate: attDate } },
        });

        if (existingRec?.isLocked) {
          errorCount += 1;
          errors.push(`Locked payroll record skipped for ${emp.employeeCode} on ${attDateStr}`);
          continue;
        }

        const dayOfWeek = attDate.getUTCDay();
        const weeklyOffDays = Array.isArray(assignment?.shift?.weeklyOffDays)
          ? (assignment!.shift.weeklyOffDays as number[])
          : Array.isArray(cs?.workingDays)
            ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !(cs!.workingDays as number[]).includes(d))
            : [0, 6];
        const isWeeklyOff = weeklyOffDays.includes(dayOfWeek);
        const isHoliday = Boolean(holiday);

        const nextCheckIn =
          existingRec?.checkInAt && existingRec.checkInAt <= punch.eventTimestamp
            ? existingRec.checkInAt
            : punch.eventTimestamp;

        let nextCheckOut = existingRec?.checkOutAt ?? null;
        if (punch.direction === 'OUT') {
          if (!nextCheckOut || punch.eventTimestamp > nextCheckOut) {
            nextCheckOut = punch.eventTimestamp;
          }
        } else if (
          existingRec?.checkInAt &&
          punch.eventTimestamp.getTime() - existingRec.checkInAt.getTime() >= 5 * 60 * 1000
        ) {
          if (!nextCheckOut || punch.eventTimestamp > nextCheckOut) {
            nextCheckOut = punch.eventTimestamp;
          }
        }

        const metrics = this.policyEngine.evaluateMetrics({
          checkInAt: nextCheckIn,
          checkOutAt: nextCheckOut,
          breakMinutes: existingRec?.breakMinutes ?? 0,
          shift: assignment?.shift ?? null,
          policy: policyCtx.rules,
          isHoliday,
          isWeeklyOff,
        });

        await this.prisma.$transaction(async (tx) => {
          const record = await tx.attendanceRecord.upsert({
            where: {
              employeeId_attendanceDate: { employeeId: emp.id, attendanceDate: attDate },
            },
            update: {
              shiftId: assignment?.shift?.id ?? existingRec?.shiftId ?? null,
              officeLocationId: device.officeLocationId ?? existingRec?.officeLocationId ?? null,
              checkInAt: nextCheckIn,
              checkOutAt: nextCheckOut,
              workedMinutes: metrics.workedMinutes,
              lateMinutes: metrics.lateMinutes,
              earlyDepartureMinutes: metrics.earlyDepartureMinutes,
              overtimeMinutes: metrics.overtimeMinutes,
              status: metrics.status,
              source: AttendanceSource.BIOMETRIC,
              attendanceMode: AttendanceMode.OFFICE,
              verificationStatus: GeolocationVerificationStatus.NOT_APPLICABLE,
              isHolidayWork: isHoliday,
              isWeeklyOffWork: isWeeklyOff,
            },
            create: {
              employeeId: emp.id,
              shiftId: assignment?.shift?.id ?? null,
              officeLocationId: device.officeLocationId ?? null,
              attendanceDate: attDate,
              checkInAt: nextCheckIn,
              checkOutAt: nextCheckOut,
              workedMinutes: metrics.workedMinutes,
              lateMinutes: metrics.lateMinutes,
              earlyDepartureMinutes: metrics.earlyDepartureMinutes,
              overtimeMinutes: metrics.overtimeMinutes,
              status: metrics.status,
              source: AttendanceSource.BIOMETRIC,
              attendanceMode: AttendanceMode.OFFICE,
              verificationStatus: GeolocationVerificationStatus.NOT_APPLICABLE,
              isHolidayWork: isHoliday,
              isWeeklyOffWork: isWeeklyOff,
            },
          });

          await tx.attendanceEvent.create({
            data: {
              employeeId: emp.id,
              attendanceRecordId: record.id,
              biometricDeviceId: deviceId,
              eventType: AttendanceEventType.BIOMETRIC_PUNCH,
              source: AttendanceSource.BIOMETRIC,
              attendanceMode: AttendanceMode.OFFICE,
              eventTimestamp: punch.eventTimestamp,
              externalEventId: punch.externalEventId,
              verificationStatus: GeolocationVerificationStatus.NOT_APPLICABLE,
              rawPayload: punch.rawPayload as Prisma.InputJsonValue,
            },
          });
        });

        ingestedCount += 1;
        burstCountByEmp.set(emp.id, (burstCountByEmp.get(emp.id) ?? 0) + 1);
      } catch (err: any) {
        errorCount += 1;
        errors.push(`Error for ${emp.employeeCode}: ${err?.message || 'unknown error'}`);
      }
    }

    for (const [empId, count] of burstCountByEmp.entries()) {
      if (count >= 10) {
        const dStr = toCompanyDateString(new Date());
        await this.anomalyService.raiseAnomalyIfNew({
          employeeId: empId,
          anomalyDate: new Date(`${dStr}T00:00:00.000Z`),
          anomalyType: AnomalyType.SUSPICIOUS_SYNC_BURST,
          severity: AnomalySeverity.HIGH,
          ruleCode: 'BIOMETRIC_SYNC_BURST',
          summary: `${count} biometric punches synced in a single batch from ${device.name}.`,
          details: { deviceCode: device.code, count },
        });
      }
    }

    const status: BiometricSyncStatus =
      errorCount > 0 && ingestedCount === 0
        ? BiometricSyncStatus.FAILED
        : unmappedCount > 0 || errorCount > 0
          ? BiometricSyncStatus.PARTIAL
          : BiometricSyncStatus.SUCCESS;

    const completedAt = new Date();
    const summaryText = `Fetched ${punches.length}: ingested ${ingestedCount}, duplicates ${duplicateCount}, unmapped ${unmappedCount}, errors ${errorCount}`;

    const syncLog = await this.prisma.biometricSyncLog.create({
      data: {
        deviceId,
        triggeredByUserId: actor?.userId ?? null,
        triggerMode,
        status,
        totalFetched: punches.length,
        ingestedCount,
        duplicateCount,
        unmappedCount,
        errorCount,
        errorSummary: errors.length > 0 ? errors.slice(0, 10).join(' | ').slice(0, 980) : null,
        rawSample: punches.slice(0, 5).map((p) => p.rawPayload) as Prisma.InputJsonValue,
        startedAt,
        completedAt,
      },
    });

    await this.prisma.biometricDevice.update({
      where: { id: deviceId },
      data: {
        lastSyncAt: completedAt,
        lastSyncStatus: status,
        lastSyncMessage: summaryText,
      },
    });

    if (actor) {
      await this.auditLogs.log({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'BIOMETRIC_DEVICE_SYNCED',
        entityType: 'BiometricDevice',
        entityId: deviceId,
        afterData: { status, summaryText },
      });
    }

    if (status === BiometricSyncStatus.FAILED) {
      const hrUsers = await this.prisma.userRole.findMany({
        where: { role: { code: 'HR_ADMIN' } },
        select: { userId: true },
      });
      for (const u of hrUsers.slice(0, 3)) {
        await this.notifications.notify({
          userId: u.userId,
          category: 'ATTENDANCE',
          title: `Biometric sync alert: ${device.name}`,
          message: summaryText,
          actionUrl: '/attendance/biometrics',
          dedupeKey: `biosync:${syncLog.id}:${u.userId}`,
        });
      }
    }

    return syncLog;
  }

  async listSyncLogs(deviceId?: string, limit = 30) {
    return this.prisma.biometricSyncLog.findMany({
      where: deviceId ? { deviceId } : {},
      include: {
        device: { select: { id: true, code: true, name: true, provider: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
  }
}
