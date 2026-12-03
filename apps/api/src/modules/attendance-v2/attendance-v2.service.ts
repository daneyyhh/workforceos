import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnomalySeverity,
  AnomalyType,
  AttendanceEventType,
  AttendanceMode,
  AttendanceSource,
  GeolocationVerificationStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { haversineDistanceMeters, toCompanyDateString } from '@workforceos/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { AttendanceAnomalyService } from './attendance-anomaly.service';
import {
  AttendancePolicyEngine,
  OfficeGeofenceInput,
  PolicyRulesConfig,
} from './attendance-policy.engine';

@Injectable()
export class AttendanceV2Service {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyScope: HierarchyScopeService,
    private readonly policyEngine: AttendancePolicyEngine,
    private readonly anomalyService: AttendanceAnomalyService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async resolvePolicyForDepartment(departmentId?: string | null): Promise<{
    id: string | null;
    rules: PolicyRulesConfig;
    locationRetentionDays: number;
    repeatedLateThresholdPer30Days: number;
  }> {
    const deptPolicy = departmentId
      ? await this.prisma.workforcePolicy.findFirst({
          where: { departmentId, isActive: true },
        })
      : null;

    const globalPolicy =
      deptPolicy ??
      (await this.prisma.workforcePolicy.findFirst({
        where: { departmentId: null, isActive: true },
        orderBy: { createdAt: 'asc' },
      }));

    if (globalPolicy) {
      return {
        id: globalPolicy.id,
        rules: {
          officeStartTime: globalPolicy.officeStartTime,
          officeEndTime: globalPolicy.officeEndTime,
          graceMinutesLate: globalPolicy.graceMinutesLate,
          graceMinutesEarly: globalPolicy.graceMinutesEarly,
          halfDayMinutes: globalPolicy.halfDayMinutes,
          fullDayMinutes: globalPolicy.fullDayMinutes,
          breakExpectedMinutes: globalPolicy.breakExpectedMinutes,
          overtimeThresholdMinutes: globalPolicy.overtimeThresholdMinutes,
          allowWfhMode: globalPolicy.allowWfhMode,
          allowFieldMode: globalPolicy.allowFieldMode,
          allowClientSiteMode: globalPolicy.allowClientSiteMode,
          requireLocationForOfficeCheckIn: globalPolicy.requireLocationForOfficeCheckIn,
          excessiveHoursThresholdMinutes: globalPolicy.excessiveHoursThresholdMinutes,
        },
        locationRetentionDays: globalPolicy.locationRetentionDays,
        repeatedLateThresholdPer30Days: globalPolicy.repeatedLateThresholdPer30Days,
      };
    }

    const cs = await this.prisma.companySetting.findFirst();
    return {
      id: null,
      rules: {
        officeStartTime: cs?.officeStartTime ?? '09:30',
        officeEndTime: cs?.officeEndTime ?? '18:30',
        graceMinutesLate: cs?.attendanceGraceMinutes ?? 15,
        graceMinutesEarly: 10,
        halfDayMinutes: cs?.halfDayMinutes ?? 240,
        fullDayMinutes: 480,
        breakExpectedMinutes: 60,
        overtimeThresholdMinutes: cs?.overtimeThresholdMins ?? 540,
        allowWfhMode: true,
        allowFieldMode: true,
        allowClientSiteMode: true,
        requireLocationForOfficeCheckIn: true,
        excessiveHoursThresholdMinutes: 720,
      },
      locationRetentionDays: 180,
      repeatedLateThresholdPer30Days: 3,
    };
  }

  private async resolveOfficeAndGeofence(
    officeLocationId: string | undefined,
    departmentId: string | null,
    lat?: number,
    lon?: number,
  ): Promise<{ officeId: string | null; geofence: OfficeGeofenceInput | null }> {
    let office = officeLocationId
      ? await this.prisma.officeLocation.findUnique({ where: { id: officeLocationId } })
      : null;

    if (!office) {
      const offices = await this.prisma.officeLocation.findMany({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (offices.length > 0 && typeof lat === 'number' && typeof lon === 'number') {
        let best = offices[0];
        let bestDist = haversineDistanceMeters(
          lat,
          lon,
          Number(best.latitude),
          Number(best.longitude),
        );
        for (const candidate of offices.slice(1)) {
          const d = haversineDistanceMeters(
            lat,
            lon,
            Number(candidate.latitude),
            Number(candidate.longitude),
          );
          if (d < bestDist) {
            best = candidate;
            bestDist = d;
          }
        }
        office = best;
      } else {
        office = offices[0] ?? null;
      }
    }

    if (!office) return { officeId: null, geofence: null };

    const policy =
      (departmentId
        ? await this.prisma.geofencePolicy.findFirst({
            where: { officeLocationId: office.id, departmentId, isActive: true },
          })
        : null) ??
      (await this.prisma.geofencePolicy.findFirst({
        where: { officeLocationId: office.id, departmentId: null, isActive: true },
      }));

    return {
      officeId: office.id,
      geofence: {
        officeLocationId: office.id,
        officeName: office.name,
        officeLatitude: Number(office.latitude),
        officeLongitude: Number(office.longitude),
        radiusMeters: policy?.radiusMeters ?? office.defaultRadiusMeters,
        requireGeofenceForOffice: policy?.requireGeofenceForOffice ?? true,
        allowOutsideWithReason: policy?.allowOutsideWithReason ?? true,
      },
    };
  }

  private async getEmployeeContextForDate(employeeId: string, dateObj: Date) {
    const [employee, assignment, holiday, companySetting] = await Promise.all([
      this.prisma.employee.findUnique({ where: { id: employeeId } }),
      this.prisma.employeeShiftAssignment.findFirst({
        where: {
          employeeId,
          effectiveFrom: { lte: dateObj },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: dateObj } }],
        },
        include: { shift: true },
        orderBy: { effectiveFrom: 'desc' },
      }),
      this.prisma.holiday.findFirst({
        where: { date: dateObj, isActive: true },
      }),
      this.prisma.companySetting.findFirst(),
    ]);

    if (!employee) throw new NotFoundException('Employee profile not found');

    const dayOfWeek = dateObj.getUTCDay();
    const weeklyOffDays = Array.isArray(assignment?.shift?.weeklyOffDays)
      ? (assignment?.shift?.weeklyOffDays as number[])
      : Array.isArray(companySetting?.workingDays)
        ? [0, 1, 2, 3, 4, 5, 6].filter(
            (d) => !(companySetting!.workingDays as number[]).includes(d),
          )
        : [0, 6];

    return {
      employee,
      shift: assignment?.shift ?? null,
      isHoliday: Boolean(holiday),
      isWeeklyOff: weeklyOffDays.includes(dayOfWeek),
    };
  }

  async locationCheckIn(
    dto: {
      attendanceMode?: AttendanceMode;
      officeLocationId?: string;
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      consentGranted?: boolean;
      consentTextVersion?: string;
      reasonNote?: string;
      locationUnavailable?: boolean;
      source?: AttendanceSource;
      notes?: string;
    },
    actor: AuthUserContext,
  ) {
    if (!actor.employeeId) {
      throw new ForbiddenException('Only accounts linked to an employee profile can check in');
    }

    const now = new Date();
    const todayStr = toCompanyDateString(now);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const ctx = await this.getEmployeeContextForDate(actor.employeeId, todayDate);
    const policyCtx = await this.resolvePolicyForDepartment(ctx.employee.departmentId);
    const mode = dto.attendanceMode ?? AttendanceMode.OFFICE;

    const existing = await this.prisma.attendanceRecord.findUnique({
      where: {
        employeeId_attendanceDate: { employeeId: actor.employeeId, attendanceDate: todayDate },
      },
    });
    if (existing?.isLocked) {
      throw new BadRequestException('Attendance record is locked for payroll');
    }
    if (existing?.checkInAt) {
      throw new BadRequestException('Already checked in for today');
    }

    const { officeId, geofence } = await this.resolveOfficeAndGeofence(
      dto.officeLocationId,
      ctx.employee.departmentId,
      dto.latitude,
      dto.longitude,
    );

    const locEval = this.policyEngine.evaluateLocation({
      attendanceMode: mode,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      accuracyMeters: dto.accuracyMeters ?? null,
      consentGranted: dto.consentGranted ?? false,
      locationUnavailable: dto.locationUnavailable ?? false,
      reasonNote: dto.reasonNote ?? dto.notes ?? null,
      policy: policyCtx.rules,
      officeGeofence: geofence,
    });

    const metrics = this.policyEngine.evaluateMetrics({
      checkInAt: now,
      checkOutAt: null,
      breakMinutes: 0,
      shift: ctx.shift,
      policy: policyCtx.rules,
      isHoliday: ctx.isHoliday,
      isWeeklyOff: ctx.isWeeklyOff,
    });

    const hasCoords =
      typeof dto.latitude === 'number' && typeof dto.longitude === 'number';
    const expiresAt = new Date(
      now.getTime() + policyCtx.locationRetentionDays * 24 * 60 * 60 * 1000,
    );
    const source =
      dto.source ?? (hasCoords ? AttendanceSource.GEOLOCATION : AttendanceSource.WEB);

    const result = await this.prisma.$transaction(async (tx) => {
      const record = await tx.attendanceRecord.upsert({
        where: {
          employeeId_attendanceDate: { employeeId: actor.employeeId!, attendanceDate: todayDate },
        },
        update: {
          shiftId: ctx.shift?.id ?? null,
          officeLocationId: officeId,
          checkInAt: now,
          lateMinutes: metrics.lateMinutes,
          status: metrics.status,
          source,
          attendanceMode: mode,
          verificationStatus: locEval.verificationStatus,
          isHolidayWork: ctx.isHoliday,
          isWeeklyOffWork: ctx.isWeeklyOff,
          notes: dto.reasonNote ?? dto.notes ?? existing?.notes ?? null,
        },
        create: {
          employeeId: actor.employeeId!,
          shiftId: ctx.shift?.id ?? null,
          officeLocationId: officeId,
          attendanceDate: todayDate,
          checkInAt: now,
          lateMinutes: metrics.lateMinutes,
          status: metrics.status,
          source,
          attendanceMode: mode,
          verificationStatus: locEval.verificationStatus,
          isHolidayWork: ctx.isHoliday,
          isWeeklyOffWork: ctx.isWeeklyOff,
          notes: dto.reasonNote ?? dto.notes ?? null,
        },
      });

      const geolocation = await tx.attendanceGeolocation.create({
        data: {
          attendanceRecordId: record.id,
          employeeId: actor.employeeId!,
          officeLocationId: officeId,
          eventType: AttendanceEventType.CHECK_IN,
          attendanceMode: mode,
          latitude: hasCoords ? new Prisma.Decimal(dto.latitude!) : null,
          longitude: hasCoords ? new Prisma.Decimal(dto.longitude!) : null,
          accuracyMeters:
            typeof dto.accuracyMeters === 'number'
              ? new Prisma.Decimal(dto.accuracyMeters)
              : null,
          distanceMeters:
            locEval.distanceMeters !== null
              ? new Prisma.Decimal(locEval.distanceMeters)
              : null,
          verificationStatus: locEval.verificationStatus,
          consentGranted: Boolean(dto.consentGranted),
          consentTextVersion: dto.consentTextVersion ?? 'v2.0-attendance-only',
          reasonNote: dto.reasonNote ?? null,
          capturedAt: now,
          expiresAt,
        },
      });

      await tx.attendanceEvent.create({
        data: {
          employeeId: actor.employeeId!,
          attendanceRecordId: record.id,
          eventType: AttendanceEventType.CHECK_IN,
          source,
          attendanceMode: mode,
          eventTimestamp: now,
          verificationStatus: locEval.verificationStatus,
          rawPayload: {
            distanceMeters: locEval.distanceMeters,
            accuracyMeters: dto.accuracyMeters ?? null,
            consentGranted: Boolean(dto.consentGranted),
            officeLocationId: officeId,
          },
        },
      });

      return { record, geolocation, verification: locEval };
    });

    if (locEval.isAnomalyFlagged) {
      await this.anomalyService.raiseAnomalyIfNew({
        employeeId: actor.employeeId,
        attendanceRecordId: result.record.id,
        anomalyDate: todayDate,
        anomalyType: AnomalyType.OUT_OF_GEOFENCE,
        severity:
          locEval.distanceMeters && locEval.distanceMeters > 1000
            ? AnomalySeverity.HIGH
            : AnomalySeverity.MEDIUM,
        ruleCode:
          locEval.verificationStatus === GeolocationVerificationStatus.UNAVAILABLE
            ? 'GEO_UNAVAILABLE_FALLBACK'
            : 'GEO_OUTSIDE_RADIUS',
        summary: locEval.anomalyReason || 'Geolocation outside authorized perimeter',
        details: {
          distanceMeters: locEval.distanceMeters,
          attendanceMode: mode,
          reasonNote: dto.reasonNote ?? null,
        },
      });
    }

    if (metrics.isShiftDeviation) {
      await this.anomalyService.raiseAnomalyIfNew({
        employeeId: actor.employeeId,
        attendanceRecordId: result.record.id,
        anomalyDate: todayDate,
        anomalyType: AnomalyType.SHIFT_DEVIATION,
        severity: AnomalySeverity.MEDIUM,
        ruleCode: 'SHIFT_START_DEVIATION',
        summary: `Check-in deviated significantly (>120 min) from assigned shift start.`,
        details: { checkInAt: now.toISOString(), shiftId: ctx.shift?.id ?? null },
      });
    }

    if (metrics.status === 'LATE') {
      await this.anomalyService.checkRepeatedLateArrivals(
        actor.employeeId,
        todayDate,
        policyCtx.repeatedLateThresholdPer30Days,
      );
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_LOCATION_CHECKIN',
      entityType: 'AttendanceRecord',
      entityId: result.record.id,
      afterData: {
        attendanceMode: mode,
        verificationStatus: locEval.verificationStatus,
        distanceMeters: locEval.distanceMeters,
      },
    });

    return result;
  }

  async locationCheckOut(
    dto: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      consentGranted?: boolean;
      consentTextVersion?: string;
      reasonNote?: string;
      locationUnavailable?: boolean;
      notes?: string;
    },
    actor: AuthUserContext,
  ) {
    if (!actor.employeeId) {
      throw new ForbiddenException('Only accounts linked to an employee profile can check out');
    }

    const now = new Date();
    const todayStr = toCompanyDateString(now);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const rec = await this.prisma.attendanceRecord.findFirst({
      where: {
        employeeId: actor.employeeId,
        checkInAt: { not: null },
        checkOutAt: null,
      },
      include: { breaks: true, shift: true },
      orderBy: { attendanceDate: 'desc' },
    });
    if (!rec || !rec.checkInAt) {
      throw new BadRequestException('No active check-in session found');
    }
    if (rec.isLocked) {
      throw new BadRequestException('Attendance record is locked for payroll');
    }

    const ctx = await this.getEmployeeContextForDate(actor.employeeId, rec.attendanceDate);
    const policyCtx = await this.resolvePolicyForDepartment(ctx.employee.departmentId);

    const { officeId, geofence } = await this.resolveOfficeAndGeofence(
      rec.officeLocationId ?? undefined,
      ctx.employee.departmentId,
      dto.latitude,
      dto.longitude,
    );

    const hasCoords =
      typeof dto.latitude === 'number' && typeof dto.longitude === 'number';
    let locStatus: GeolocationVerificationStatus = GeolocationVerificationStatus.NOT_APPLICABLE;
    let distMeters: number | null = null;

    if (hasCoords) {
      const locEval = this.policyEngine.evaluateLocation({
        attendanceMode: rec.attendanceMode,
        latitude: dto.latitude!,
        longitude: dto.longitude!,
        accuracyMeters: dto.accuracyMeters ?? null,
        consentGranted: dto.consentGranted ?? false,
        locationUnavailable: dto.locationUnavailable ?? false,
        reasonNote: dto.reasonNote ?? dto.notes ?? null,
        policy: { ...policyCtx.rules, requireLocationForOfficeCheckIn: false },
        officeGeofence: geofence
          ? { ...geofence, requireGeofenceForOffice: false, allowOutsideWithReason: true }
          : null,
      });
      locStatus = locEval.verificationStatus;
      distMeters = locEval.distanceMeters;
    }

    let totalBreakMinutes = 0;
    for (const b of rec.breaks) {
      if (!b.breakEndAt) {
        totalBreakMinutes += Math.max(
          0,
          Math.round((now.getTime() - b.breakStartAt.getTime()) / 60000),
        );
      } else {
        totalBreakMinutes += b.durationMinutes;
      }
    }

    const metrics = this.policyEngine.evaluateMetrics({
      checkInAt: rec.checkInAt,
      checkOutAt: now,
      breakMinutes: totalBreakMinutes,
      shift: rec.shift ?? ctx.shift,
      policy: policyCtx.rules,
      isHoliday: rec.isHolidayWork || ctx.isHoliday,
      isWeeklyOff: rec.isWeeklyOffWork || ctx.isWeeklyOff,
    });

    const expiresAt = new Date(
      now.getTime() + policyCtx.locationRetentionDays * 24 * 60 * 60 * 1000,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const b of rec.breaks.filter((br) => !br.breakEndAt)) {
        const dur = Math.max(0, Math.round((now.getTime() - b.breakStartAt.getTime()) / 60000));
        await tx.attendanceBreak.update({
          where: { id: b.id },
          data: { breakEndAt: now, durationMinutes: dur },
        });
      }

      const nextRecord = await tx.attendanceRecord.update({
        where: { id: rec.id },
        data: {
          checkOutAt: now,
          breakMinutes: totalBreakMinutes,
          workedMinutes: metrics.workedMinutes,
          lateMinutes: metrics.lateMinutes,
          earlyDepartureMinutes: metrics.earlyDepartureMinutes,
          overtimeMinutes: metrics.overtimeMinutes,
          status: metrics.status,
          notes: dto.notes ?? rec.notes,
        },
      });

      if (hasCoords) {
        await tx.attendanceGeolocation.create({
          data: {
            attendanceRecordId: rec.id,
            employeeId: actor.employeeId!,
            officeLocationId: officeId,
            eventType: AttendanceEventType.CHECK_OUT,
            attendanceMode: rec.attendanceMode,
            latitude: new Prisma.Decimal(dto.latitude!),
            longitude: new Prisma.Decimal(dto.longitude!),
            accuracyMeters:
              typeof dto.accuracyMeters === 'number'
                ? new Prisma.Decimal(dto.accuracyMeters)
                : null,
            distanceMeters:
              distMeters !== null ? new Prisma.Decimal(distMeters) : null,
            verificationStatus: locStatus,
            consentGranted: Boolean(dto.consentGranted),
            consentTextVersion: dto.consentTextVersion ?? 'v2.0-attendance-only',
            reasonNote: dto.reasonNote ?? null,
            capturedAt: now,
            expiresAt,
          },
        });
      }

      await tx.attendanceEvent.create({
        data: {
          employeeId: actor.employeeId!,
          attendanceRecordId: rec.id,
          eventType: AttendanceEventType.CHECK_OUT,
          source: hasCoords ? AttendanceSource.GEOLOCATION : AttendanceSource.WEB,
          attendanceMode: rec.attendanceMode,
          eventTimestamp: now,
          verificationStatus: locStatus,
          rawPayload: {
            distanceMeters: distMeters,
            workedMinutes: metrics.workedMinutes,
            overtimeMinutes: metrics.overtimeMinutes,
          },
        },
      });

      return nextRecord;
    });

    if (metrics.isExcessiveHours) {
      await this.anomalyService.raiseAnomalyIfNew({
        employeeId: actor.employeeId,
        attendanceRecordId: updated.id,
        anomalyDate: rec.attendanceDate ?? todayDate,
        anomalyType: AnomalyType.EXCESSIVE_HOURS,
        severity: AnomalySeverity.HIGH,
        ruleCode: 'EXCESSIVE_DAILY_HOURS',
        summary: `Worked ${metrics.workedMinutes} minutes in a single shift (threshold: ${policyCtx.rules.excessiveHoursThresholdMinutes}m).`,
        details: { workedMinutes: metrics.workedMinutes },
      });
    }

    return updated;
  }

  // ---- Office Locations & Geofence Policies ----

  async listOfficeLocations() {
    return this.prisma.officeLocation.findMany({
      include: { geofencePolicies: { where: { isActive: true } } },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async createOfficeLocation(dto: any, actor: AuthUserContext) {
    const code = String(
      dto.code || `OFF-${Date.now().toString(36)}`,
    ).trim().toUpperCase();
    const dup = await this.prisma.officeLocation.findUnique({ where: { code } });
    if (dup) throw new ConflictException(`Office location code ${code} already exists`);

    const created = await this.prisma.officeLocation.create({
      data: {
        code,
        name: dto.name,
        addressLine1: dto.addressLine1 ?? null,
        city: dto.city ?? null,
        state: dto.state ?? null,
        country: dto.country ?? 'India',
        latitude: new Prisma.Decimal(dto.latitude),
        longitude: new Prisma.Decimal(dto.longitude),
        defaultRadiusMeters: dto.defaultRadiusMeters ?? 150,
        timezone: dto.timezone ?? 'Asia/Kolkata',
        isActive: dto.isActive ?? true,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFICE_LOCATION_CREATED',
      entityType: 'OfficeLocation',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async updateOfficeLocation(id: string, dto: any, actor: AuthUserContext) {
    const existing = await this.prisma.officeLocation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Office location not found');
    const updated = await this.prisma.officeLocation.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.addressLine1 !== undefined ? { addressLine1: dto.addressLine1 } : {}),
        ...(dto.city !== undefined ? { city: dto.city } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.latitude !== undefined ? { latitude: new Prisma.Decimal(dto.latitude) } : {}),
        ...(dto.longitude !== undefined ? { longitude: new Prisma.Decimal(dto.longitude) } : {}),
        ...(dto.defaultRadiusMeters !== undefined
          ? { defaultRadiusMeters: dto.defaultRadiusMeters }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFICE_LOCATION_UPDATED',
      entityType: 'OfficeLocation',
      entityId: id,
      afterData: dto,
    });
    return updated;
  }

  async deleteOfficeLocation(id: string) {
    const existing = await this.prisma.officeLocation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Office location not found');
    return this.prisma.officeLocation.update({ where: { id }, data: { isActive: false } });
  }

  async listGeofencePolicies() {
    return this.prisma.geofencePolicy.findMany({
      include: {
        officeLocation: { select: { id: true, code: true, name: true, city: true } },
        department: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGeofencePolicy(dto: any, actor: AuthUserContext) {
    const office = await this.prisma.officeLocation.findUnique({
      where: { id: dto.officeLocationId },
    });
    if (!office) throw new BadRequestException('Invalid officeLocationId');

    const created = await this.prisma.geofencePolicy.create({
      data: {
        name: dto.name,
        officeLocationId: dto.officeLocationId,
        departmentId: dto.departmentId || null,
        radiusMeters: dto.radiusMeters ?? office.defaultRadiusMeters,
        allowedModes: (dto.allowedModes ?? [
          'OFFICE',
          'HYBRID',
          'WFH',
          'FIELD',
          'CLIENT_SITE',
        ]) as Prisma.InputJsonValue,
        requireGeofenceForOffice: dto.requireGeofenceForOffice ?? true,
        allowOutsideWithReason: dto.allowOutsideWithReason ?? true,
        allowFallbackRegularization: dto.allowFallbackRegularization ?? true,
        isActive: dto.isActive ?? true,
      },
      include: {
        officeLocation: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'GEOFENCE_POLICY_CREATED',
      entityType: 'GeofencePolicy',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async updateGeofencePolicy(id: string, dto: any, actor: AuthUserContext) {
    const existing = await this.prisma.geofencePolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Geofence policy not found');
    const updated = await this.prisma.geofencePolicy.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.radiusMeters !== undefined ? { radiusMeters: dto.radiusMeters } : {}),
        ...(dto.allowedModes !== undefined
          ? { allowedModes: dto.allowedModes as Prisma.InputJsonValue }
          : {}),
        ...(dto.requireGeofenceForOffice !== undefined
          ? { requireGeofenceForOffice: dto.requireGeofenceForOffice }
          : {}),
        ...(dto.allowOutsideWithReason !== undefined
          ? { allowOutsideWithReason: dto.allowOutsideWithReason }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'GEOFENCE_POLICY_UPDATED',
      entityType: 'GeofencePolicy',
      entityId: id,
      afterData: dto,
    });
    return updated;
  }

  async deleteGeofencePolicy(id: string) {
    const existing = await this.prisma.geofencePolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Geofence policy not found');
    return this.prisma.geofencePolicy.delete({ where: { id } });
  }

  // ---- Workforce Policies ----

  async listWorkforcePolicies() {
    return this.prisma.workforcePolicy.findMany({
      include: { department: { select: { id: true, code: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertWorkforcePolicy(dto: any, actor: AuthUserContext) {
    const existing = dto.departmentId
      ? await this.prisma.workforcePolicy.findUnique({ where: { departmentId: dto.departmentId } })
      : await this.prisma.workforcePolicy.findFirst({ where: { departmentId: null } });

    const data: Prisma.WorkforcePolicyUncheckedCreateInput = {
      name: dto.name ?? 'Enterprise Workforce Policy',
      departmentId: dto.departmentId || null,
      officeStartTime: dto.officeStartTime ?? '09:30',
      officeEndTime: dto.officeEndTime ?? '18:30',
      graceMinutesLate: dto.graceMinutesLate ?? 15,
      graceMinutesEarly: dto.graceMinutesEarly ?? 10,
      halfDayMinutes: dto.halfDayMinutes ?? 240,
      fullDayMinutes: dto.fullDayMinutes ?? 480,
      breakExpectedMinutes: dto.breakExpectedMinutes ?? 60,
      minRestHoursBetweenShifts: dto.minRestHoursBetweenShifts ?? 11,
      overtimeThresholdMinutes: dto.overtimeThresholdMinutes ?? 540,
      maxDailyOvertimeMinutes: dto.maxDailyOvertimeMinutes ?? 240,
      maxMonthlyOvertimeMinutes: dto.maxMonthlyOvertimeMinutes ?? 3000,
      defaultOvertimeMultiplier: new Prisma.Decimal(dto.defaultOvertimeMultiplier ?? 1.5),
      holidayOvertimeMultiplier: new Prisma.Decimal(dto.holidayOvertimeMultiplier ?? 2.0),
      weekendOvertimeMultiplier: new Prisma.Decimal(dto.weekendOvertimeMultiplier ?? 2.0),
      requireDualOvertimeApproval: dto.requireDualOvertimeApproval ?? true,
      allowWfhMode: dto.allowWfhMode ?? true,
      allowFieldMode: dto.allowFieldMode ?? true,
      allowClientSiteMode: dto.allowClientSiteMode ?? true,
      requireLocationForOfficeCheckIn: dto.requireLocationForOfficeCheckIn ?? true,
      locationRetentionDays: dto.locationRetentionDays ?? 180,
      repeatedLateThresholdPer30Days: dto.repeatedLateThresholdPer30Days ?? 3,
      excessiveHoursThresholdMinutes: dto.excessiveHoursThresholdMinutes ?? 720,
      isActive: dto.isActive ?? true,
    };

    const saved = existing
      ? await this.prisma.workforcePolicy.update({ where: { id: existing.id }, data })
      : await this.prisma.workforcePolicy.create({ data });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'WORKFORCE_POLICY_SAVED',
      entityType: 'WorkforcePolicy',
      entityId: saved.id,
      afterData: saved,
    });

    return saved;
  }

  // ---- Privacy-Restricted Location History & Retention ----

  async getLocationHistory(
    query: { employeeId?: string; verificationStatus?: GeolocationVerificationStatus; page?: number; limit?: number },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'attendance', PermissionAction.READ);
    if (!scope) throw new ForbiddenException('Not authorized to access location history');

    const isPrivilegedHr = actor.roles.includes('HR_ADMIN');

    if (scope === PermissionScope.SELF && query.employeeId && query.employeeId !== actor.employeeId) {
      throw new ForbiddenException('Location privacy policy: employees cannot inspect other employees’ coordinates');
    }

    const scopedIds = isPrivilegedHr
      ? null
      : await this.hierarchyScope.resolveVisibleEmployeeIds(
          actor,
          'attendance',
          PermissionAction.READ,
        );

    const where: Prisma.AttendanceGeolocationWhereInput = {};
    if (scopedIds) {
      if (query.employeeId && !scopedIds.includes(query.employeeId)) {
        throw new ForbiddenException('Location access denied outside reporting hierarchy');
      }
      where.employeeId = query.employeeId ? query.employeeId : { in: scopedIds };
    } else if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.verificationStatus) {
      where.verificationStatus = query.verificationStatus;
    }

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const [rows, total] = await Promise.all([
      this.prisma.attendanceGeolocation.findMany({
        where,
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          officeLocation: { select: { id: true, code: true, name: true } },
        },
        orderBy: { capturedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.attendanceGeolocation.count({ where }),
    ]);

    return {
      data: rows,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async purgeExpiredGeolocations(actor?: AuthUserContext) {
    const now = new Date();
    const res = await this.prisma.attendanceGeolocation.updateMany({
      where: {
        expiresAt: { lte: now },
        OR: [{ latitude: { not: null } }, { longitude: { not: null } }],
      },
      data: {
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        reasonNote: 'Coordinates anonymized per retention policy',
      },
    });

    if (actor) {
      await this.auditLogs.log({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'GEOLOCATION_RETENTION_PURGE',
        entityType: 'AttendanceGeolocation',
        afterData: { anonymizedCount: res.count },
      });
    }

    return { anonymizedCount: res.count };
  }

  async listAttendanceEvents(
    query: { employeeId?: string; source?: AttendanceSource; page?: number; limit?: number },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'attendance',
      PermissionAction.READ,
    );
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));

    const where: Prisma.AttendanceEventWhereInput = {};
    if (scopedIds) {
      where.employeeId = query.employeeId
        ? scopedIds.includes(query.employeeId)
          ? query.employeeId
          : '__none__'
        : { in: scopedIds };
    } else if (query.employeeId) {
      where.employeeId = query.employeeId;
    }
    if (query.source) where.source = query.source;

    const [rows, total] = await Promise.all([
      this.prisma.attendanceEvent.findMany({
        where,
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          biometricDevice: { select: { id: true, code: true, name: true, provider: true } },
        },
        orderBy: { eventTimestamp: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.attendanceEvent.count({ where }),
    ]);

    return { data: rows, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  }
}
