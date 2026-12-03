import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  AdjustmentStatus,
  AttendanceSource,
  AttendanceStatus,
  PermissionAction,
  Prisma,
} from '@prisma/client';
import {
  DEFAULT_TIMEZONE,
  getMinutesInDay,
  parseTimeToMinutes,
  toCompanyDateString,
} from '@workforceos/shared';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export class CheckInOutDto {
  @ApiPropertyOptional({ enum: AttendanceSource, default: AttendanceSource.WEB })
  @IsOptional()
  @IsEnum(AttendanceSource)
  source: AttendanceSource = AttendanceSource.WEB;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AttendanceQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({ enum: AttendanceStatus })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;
}

export class CreateAdjustmentDto {
  @ApiProperty()
  @IsDateString()
  attendanceDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  requestedCheckInAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  requestedCheckOutAt?: string;

  @ApiPropertyOptional({ enum: AttendanceStatus })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  requestedStatus?: AttendanceStatus;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class ReviewAdjustmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comments?: string;
}

export class HrAdjustAttendanceDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsDateString()
  attendanceDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  checkInAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  checkOutAt?: string;

  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async getCompanyTimezone(): Promise<string> {
    const settings = await this.prisma.companySetting.findFirst({ select: { timezone: true } });
    return settings?.timezone || DEFAULT_TIMEZONE;
  }

  private async getEffectiveShift(employeeId: string, date: Date) {
    const assignment = await this.prisma.employeeShiftAssignment.findFirst({
      where: {
        employeeId,
        effectiveFrom: { lte: date },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (assignment?.shift) return assignment.shift;
    return this.prisma.shift.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
  }

  private computeAttendanceMetrics(params: {
    checkInAt: Date;
    checkOutAt: Date | null;
    breakMinutes: number;
    timeZone: string;
    shift: {
      startTime: string;
      endTime: string;
      isOvernight: boolean;
      graceMinutesLate: number;
      graceMinutesEarly: number;
      minFullDayMinutes: number;
      minHalfDayMinutes: number;
    } | null;
  }) {
    const checkInMins = getMinutesInDay(params.checkInAt, params.timeZone);
    const shiftStartMins = params.shift ? parseTimeToMinutes(params.shift.startTime) : 570; // 09:30
    const shiftEndMins = params.shift ? parseTimeToMinutes(params.shift.endTime) : 1110; // 18:30
    const graceLate = params.shift?.graceMinutesLate ?? 15;
    const graceEarly = params.shift?.graceMinutesEarly ?? 10;
    const fullDayMins = params.shift?.minFullDayMinutes ?? 480;
    const halfDayMins = params.shift?.minHalfDayMinutes ?? 240;

    let lateMinutes = 0;
    if (params.shift?.isOvernight) {
      // Overnight shift starting e.g. 22:00 (1320): morning hours 00:00-08:00 are offset +1440
      const adjCheckIn = checkInMins < 720 ? checkInMins + 1440 : checkInMins;
      if (adjCheckIn > shiftStartMins + graceLate) {
        lateMinutes = adjCheckIn - shiftStartMins;
      }
    } else if (checkInMins > shiftStartMins + graceLate) {
      lateMinutes = checkInMins - shiftStartMins;
    }

    let workedMinutes = 0;
    let earlyDepartureMinutes = 0;
    let overtimeMinutes = 0;
    let status: AttendanceStatus = lateMinutes > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

    if (params.checkOutAt) {
      const elapsedMins = Math.max(
        0,
        Math.round((params.checkOutAt.getTime() - params.checkInAt.getTime()) / 60000),
      );
      workedMinutes = Math.max(0, elapsedMins - params.breakMinutes);

      const checkOutMins = getMinutesInDay(params.checkOutAt, params.timeZone);
      const effectiveShiftEnd =
        params.shift?.isOvernight && shiftEndMins < shiftStartMins
          ? shiftEndMins + 1440
          : shiftEndMins;
      const effectiveCheckOut =
        params.shift?.isOvernight && checkOutMins < shiftStartMins
          ? checkOutMins + 1440
          : checkOutMins;

      if (effectiveCheckOut < effectiveShiftEnd - graceEarly) {
        earlyDepartureMinutes = effectiveShiftEnd - effectiveCheckOut;
      }

      if (workedMinutes > fullDayMins) {
        overtimeMinutes = workedMinutes - fullDayMins;
      }

      if (workedMinutes < halfDayMins) {
        status = AttendanceStatus.HALF_DAY;
      } else if (workedMinutes < fullDayMins && workedMinutes >= halfDayMins) {
        status = AttendanceStatus.HALF_DAY;
      } else if (lateMinutes > 0) {
        status = AttendanceStatus.LATE;
      } else {
        status = AttendanceStatus.PRESENT;
      }
    }

    return {
      workedMinutes,
      lateMinutes,
      earlyDepartureMinutes,
      overtimeMinutes,
      status,
    };
  }

  async checkIn(dto: CheckInOutDto, actor: AuthUserContext) {
    if (!actor.employeeId) {
      throw new BadRequestException('Authenticated user has no linked employee record');
    }

    const now = new Date(); // Server-side timestamp strictly
    const tz = await this.getCompanyTimezone();
    const todayStr = toCompanyDateString(now, tz);
    const todayDate = new Date(todayStr);

    // Prevent duplicate open check-in (including overnight shift open from yesterday)
    const openRecord = await this.prisma.attendanceRecord.findFirst({
      where: {
        employeeId: actor.employeeId,
        checkInAt: { not: null },
        checkOutAt: null,
      },
      orderBy: { attendanceDate: 'desc' },
    });
    if (openRecord) {
      throw new BadRequestException(
        `Already checked in for ${openRecord.attendanceDate.toISOString().slice(0, 10)}. Please check out first.`,
      );
    }

    const existingToday = await this.prisma.attendanceRecord.findUnique({
      where: {
        employeeId_attendanceDate: { employeeId: actor.employeeId, attendanceDate: todayDate },
      },
    });
    if (existingToday && existingToday.checkInAt) {
      throw new BadRequestException('Attendance already recorded for today');
    }

    const shift = await this.getEffectiveShift(actor.employeeId, todayDate);
    const metrics = this.computeAttendanceMetrics({
      checkInAt: now,
      checkOutAt: null,
      breakMinutes: 0,
      timeZone: tz,
      shift,
    });

    const record = await this.prisma.attendanceRecord.upsert({
      where: {
        employeeId_attendanceDate: { employeeId: actor.employeeId, attendanceDate: todayDate },
      },
      update: {
        shiftId: shift?.id ?? null,
        checkInAt: now,
        lateMinutes: metrics.lateMinutes,
        status: metrics.status,
        source: dto.source ?? AttendanceSource.WEB,
        notes: dto.notes,
      },
      create: {
        employeeId: actor.employeeId,
        shiftId: shift?.id ?? null,
        attendanceDate: todayDate,
        checkInAt: now,
        lateMinutes: metrics.lateMinutes,
        status: metrics.status,
        source: dto.source ?? AttendanceSource.WEB,
        notes: dto.notes,
      },
      include: { shift: true, breaks: true },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_CHECK_IN',
      entityType: 'AttendanceRecord',
      entityId: record.id,
      afterData: { checkInAt: now.toISOString(), lateMinutes: record.lateMinutes, source: record.source },
    });

    return record;
  }

  async startBreak(actor: AuthUserContext) {
    if (!actor.employeeId) throw new BadRequestException('No linked employee record');
    const openRecord = await this.prisma.attendanceRecord.findFirst({
      where: { employeeId: actor.employeeId, checkInAt: { not: null }, checkOutAt: null },
      include: { breaks: true },
      orderBy: { attendanceDate: 'desc' },
    });
    if (!openRecord) {
      throw new BadRequestException('You must check in before starting a break');
    }
    if (openRecord.breaks.some((b) => !b.breakEndAt)) {
      throw new BadRequestException('A break is already in progress');
    }
    return this.prisma.attendanceBreak.create({
      data: {
        attendanceRecordId: openRecord.id,
        breakStartAt: new Date(),
      },
    });
  }

  async endBreak(actor: AuthUserContext) {
    if (!actor.employeeId) throw new BadRequestException('No linked employee record');
    const openRecord = await this.prisma.attendanceRecord.findFirst({
      where: { employeeId: actor.employeeId, checkInAt: { not: null }, checkOutAt: null },
      include: { breaks: true },
      orderBy: { attendanceDate: 'desc' },
    });
    if (!openRecord) throw new BadRequestException('No active attendance session found');
    const openBreak = openRecord.breaks.find((b) => !b.breakEndAt);
    if (!openBreak) throw new BadRequestException('No active break to end');

    const now = new Date();
    const durationMinutes = Math.max(
      0,
      Math.round((now.getTime() - openBreak.breakStartAt.getTime()) / 60000),
    );

    return this.prisma.$transaction(async (tx) => {
      const updatedBreak = await tx.attendanceBreak.update({
        where: { id: openBreak.id },
        data: { breakEndAt: now, durationMinutes },
      });
      const allBreaks = await tx.attendanceBreak.findMany({
        where: { attendanceRecordId: openRecord.id },
      });
      const totalBreakMins = allBreaks.reduce((acc, b) => acc + b.durationMinutes, 0);
      await tx.attendanceRecord.update({
        where: { id: openRecord.id },
        data: { breakMinutes: totalBreakMins },
      });
      return updatedBreak;
    });
  }

  async checkOut(dto: CheckInOutDto, actor: AuthUserContext) {
    if (!actor.employeeId) {
      throw new BadRequestException('Authenticated user has no linked employee record');
    }

    const now = new Date();
    const tz = await this.getCompanyTimezone();

    const openRecord = await this.prisma.attendanceRecord.findFirst({
      where: {
        employeeId: actor.employeeId,
        checkInAt: { not: null },
        checkOutAt: null,
      },
      include: { shift: true, breaks: true },
      orderBy: { attendanceDate: 'desc' },
    });

    if (!openRecord || !openRecord.checkInAt) {
      throw new BadRequestException('No active check-in found to check out from');
    }
    if (now <= openRecord.checkInAt) {
      throw new BadRequestException('Check-out timestamp must be after check-in timestamp');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let totalBreakMinutes = openRecord.breakMinutes;
      const openBreak = openRecord.breaks.find((b) => !b.breakEndAt);
      if (openBreak) {
        const dur = Math.max(0, Math.round((now.getTime() - openBreak.breakStartAt.getTime()) / 60000));
        await tx.attendanceBreak.update({
          where: { id: openBreak.id },
          data: { breakEndAt: now, durationMinutes: dur },
        });
        totalBreakMinutes += dur;
      }

      const metrics = this.computeAttendanceMetrics({
        checkInAt: openRecord.checkInAt!,
        checkOutAt: now,
        breakMinutes: totalBreakMinutes,
        timeZone: tz,
        shift: openRecord.shift,
      });

      return tx.attendanceRecord.update({
        where: { id: openRecord.id },
        data: {
          checkOutAt: now,
          breakMinutes: totalBreakMinutes,
          workedMinutes: metrics.workedMinutes,
          lateMinutes: metrics.lateMinutes,
          earlyDepartureMinutes: metrics.earlyDepartureMinutes,
          overtimeMinutes: metrics.overtimeMinutes,
          status: metrics.status,
          notes: dto.notes ? `${openRecord.notes ? openRecord.notes + ' | ' : ''}${dto.notes}` : openRecord.notes,
        },
        include: { shift: true, breaks: true },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_CHECK_OUT',
      entityType: 'AttendanceRecord',
      entityId: updated.id,
      afterData: {
        checkOutAt: now.toISOString(),
        workedMinutes: updated.workedMinutes,
        overtimeMinutes: updated.overtimeMinutes,
        status: updated.status,
      },
    });

    return updated;
  }

  async getMyTodayStatus(actor: AuthUserContext) {
    if (!actor.employeeId) return { record: null, shift: null };
    const tz = await this.getCompanyTimezone();
    const todayDate = new Date(toCompanyDateString(new Date(), tz));

    const openOrToday = await this.prisma.attendanceRecord.findFirst({
      where: {
        employeeId: actor.employeeId,
        OR: [{ attendanceDate: todayDate }, { checkOutAt: null }],
      },
      include: { shift: true, breaks: { orderBy: { breakStartAt: 'asc' } } },
      orderBy: { attendanceDate: 'desc' },
    });

    const shift = await this.getEffectiveShift(actor.employeeId, todayDate);
    return { record: openOrToday, shift, timezone: tz };
  }

  async findAll(query: AttendanceQueryDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'attendance',
      PermissionAction.READ,
    );

    const where: Prisma.AttendanceRecordWhereInput = {
      ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
      ...(query.employeeId
        ? visibleIds === null || visibleIds.includes(query.employeeId)
          ? { employeeId: query.employeeId }
          : { employeeId: { in: [] } }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...((query.fromDate || query.toDate)
        ? {
            attendanceDate: {
              ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
              ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            employee: {
              OR: [
                { firstName: { contains: query.search, mode: 'insensitive' } },
                { lastName: { contains: query.search, mode: 'insensitive' } },
                { employeeCode: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              department: { select: { id: true, name: true } },
            },
          },
          shift: { select: { id: true, code: true, name: true, startTime: true, endTime: true } },
          breaks: true,
        },
        orderBy: [{ attendanceDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.attendanceRecord.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getMonthlyTimesheet(params: { month: number; year: number; employeeId?: string }, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'attendance',
      PermissionAction.READ,
    );
    const targetEmpId = params.employeeId || actor.employeeId;
    if (!targetEmpId) throw new BadRequestException('employeeId is required');
    if (visibleIds !== null && !visibleIds.includes(targetEmpId)) {
      throw new ForbiddenException('Not authorized to view this timesheet');
    }

    const startDate = new Date(Date.UTC(params.year, params.month - 1, 1));
    const endDate = new Date(Date.UTC(params.year, params.month, 0));

    const [records, holidays, leaves, shift] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: {
          employeeId: targetEmpId,
          attendanceDate: { gte: startDate, lte: endDate },
        },
        include: { shift: true },
        orderBy: { attendanceDate: 'asc' },
      }),
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: startDate, lte: endDate } },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: targetEmpId,
          status: 'APPROVED',
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        include: { leaveType: true },
      }),
      this.getEffectiveShift(targetEmpId, endDate),
    ]);

    const weeklyOffDays = Array.isArray(shift?.weeklyOffDays) ? (shift.weeklyOffDays as number[]) : [0, 6];
    const holidaySet = new Map(holidays.map((h) => [h.date.toISOString().slice(0, 10), h]));
    const recordMap = new Map(records.map((r) => [r.attendanceDate.toISOString().slice(0, 10), r]));

    const daysInMonth = endDate.getUTCDate();
    const days: Array<Record<string, unknown>> = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(params.year, params.month - 1, d));
      const iso = dt.toISOString().slice(0, 10);
      const rec = recordMap.get(iso);
      const holiday = holidaySet.get(iso);
      const leave = leaves.find(
        (l) => iso >= l.startDate.toISOString().slice(0, 10) && iso <= l.endDate.toISOString().slice(0, 10),
      );
      const isWeeklyOff = weeklyOffDays.includes(dt.getUTCDay());

      days.push({
        date: iso,
        record: rec ?? null,
        derivedStatus:
          rec?.status ??
          (holiday
            ? AttendanceStatus.HOLIDAY
            : leave
              ? AttendanceStatus.ON_LEAVE
              : isWeeklyOff
                ? AttendanceStatus.WEEKLY_OFF
                : dt <= new Date()
                  ? AttendanceStatus.ABSENT
                  : null),
        holidayName: holiday?.name ?? null,
        leaveType: leave?.leaveType?.name ?? null,
      });
    }

    const totalWorkedMinutes = records.reduce((s, r) => s + r.workedMinutes, 0);
    const totalOvertimeMinutes = records.reduce((s, r) => s + r.overtimeMinutes, 0);

    return {
      employeeId: targetEmpId,
      month: params.month,
      year: params.year,
      summary: {
        presentDays: records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length,
        lateDays: records.filter((r) => r.status === 'LATE').length,
        halfDays: records.filter((r) => r.status === 'HALF_DAY').length,
        totalWorkedMinutes,
        totalOvertimeMinutes,
      },
      days,
    };
  }

  async submitAdjustment(dto: CreateAdjustmentDto, actor: AuthUserContext) {
    if (!actor.employeeId) throw new BadRequestException('No linked employee record');
    const attDate = new Date(dto.attendanceDate);
    const existingRecord = await this.prisma.attendanceRecord.findUnique({
      where: { employeeId_attendanceDate: { employeeId: actor.employeeId, attendanceDate: attDate } },
    });

    const adj = await this.prisma.attendanceAdjustment.create({
      data: {
        employeeId: actor.employeeId,
        attendanceRecordId: existingRecord?.id ?? null,
        attendanceDate: attDate,
        requestedCheckInAt: dto.requestedCheckInAt ? new Date(dto.requestedCheckInAt) : null,
        requestedCheckOutAt: dto.requestedCheckOutAt ? new Date(dto.requestedCheckOutAt) : null,
        requestedStatus: dto.requestedStatus ?? null,
        reason: dto.reason,
        status: AdjustmentStatus.PENDING,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_ADJUSTMENT_REQUESTED',
      entityType: 'AttendanceAdjustment',
      entityId: adj.id,
      afterData: adj,
    });

    const emp = await this.prisma.employee.findUnique({
      where: { id: actor.employeeId },
      select: { firstName: true, lastName: true, reportingManager: { select: { userId: true } } },
    });
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : actor.email;
    if (emp?.reportingManager?.userId) {
      await this.notifications.notify({
        userId: emp.reportingManager.userId,
        category: 'ATTENDANCE',
        title: `Attendance correction requested: ${empName}`,
        message: `${empName} requested an attendance correction for ${dto.attendanceDate}: ${dto.reason}.`,
        actionUrl: '/attendance/adjustments',
        dedupeKey: `att-adj-req:${adj.id}`,
      });
    } else {
      await this.notifications.notifyRoleUsers(['HR_ADMIN'], {
        category: 'ATTENDANCE',
        title: `Attendance correction requested: ${empName}`,
        message: `${empName} requested an attendance correction for ${dto.attendanceDate}: ${dto.reason}.`,
        actionUrl: '/attendance/adjustments',
        dedupeKey: `att-adj-req-hr:${adj.id}`,
      });
    }

    return adj;
  }

  async listAdjustments(actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'attendance',
      PermissionAction.READ,
    );
    return this.prisma.attendanceAdjustment.findMany({
      where: visibleIds !== null ? { employeeId: { in: visibleIds } } : {},
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewAdjustment(
    id: string,
    approve: boolean,
    dto: ReviewAdjustmentDto,
    actor: AuthUserContext,
  ) {
    const adj = await this.prisma.attendanceAdjustment.findUnique({ where: { id } });
    if (!adj) throw new NotFoundException('Adjustment request not found');
    if (adj.status !== AdjustmentStatus.PENDING) {
      throw new BadRequestException('Adjustment request has already been processed');
    }
    if (adj.employeeId === actor.employeeId && !actor.roles.includes('HR_ADMIN')) {
      throw new ForbiddenException('You cannot approve your own attendance adjustment');
    }

    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'attendance',
      approve ? PermissionAction.APPROVE : PermissionAction.REJECT,
    );
    if (visibleIds !== null && !visibleIds.includes(adj.employeeId)) {
      throw new ForbiddenException('Not authorized to review this employee adjustment');
    }

    const tz = await this.getCompanyTimezone();
    const shift = await this.getEffectiveShift(adj.employeeId, adj.attendanceDate);

    const updated = await this.prisma.$transaction(async (tx) => {
      const reviewed = await tx.attendanceAdjustment.update({
        where: { id },
        data: {
          status: approve ? AdjustmentStatus.APPROVED : AdjustmentStatus.REJECTED,
          reviewedByUserId: actor.userId,
          reviewedAt: new Date(),
          reviewComments: dto.comments,
        },
      });

      if (approve) {
        const existingRec = await tx.attendanceRecord.findUnique({
          where: {
            employeeId_attendanceDate: {
              employeeId: adj.employeeId,
              attendanceDate: adj.attendanceDate,
            },
          },
        });
        const checkIn = adj.requestedCheckInAt ?? existingRec?.checkInAt;
        const checkOut = adj.requestedCheckOutAt ?? existingRec?.checkOutAt;

        let workedMinutes = existingRec?.workedMinutes ?? 0;
        let lateMinutes = existingRec?.lateMinutes ?? 0;
        let earlyDepartureMinutes = existingRec?.earlyDepartureMinutes ?? 0;
        let overtimeMinutes = existingRec?.overtimeMinutes ?? 0;
        let finalStatus = adj.requestedStatus ?? existingRec?.status ?? AttendanceStatus.PRESENT;

        if (checkIn) {
          const metrics = this.computeAttendanceMetrics({
            checkInAt: checkIn,
            checkOutAt: checkOut ?? null,
            breakMinutes: existingRec?.breakMinutes ?? 0,
            timeZone: tz,
            shift,
          });
          workedMinutes = metrics.workedMinutes;
          lateMinutes = metrics.lateMinutes;
          earlyDepartureMinutes = metrics.earlyDepartureMinutes;
          overtimeMinutes = metrics.overtimeMinutes;
          if (!adj.requestedStatus) finalStatus = metrics.status;
        }

        await tx.attendanceRecord.upsert({
          where: {
            employeeId_attendanceDate: {
              employeeId: adj.employeeId,
              attendanceDate: adj.attendanceDate,
            },
          },
          update: {
            checkInAt: checkIn,
            checkOutAt: checkOut,
            workedMinutes,
            lateMinutes,
            earlyDepartureMinutes,
            overtimeMinutes,
            status: finalStatus,
            source: AttendanceSource.ADJUSTMENT,
            notes: `Adjusted: ${adj.reason}`,
          },
          create: {
            employeeId: adj.employeeId,
            shiftId: shift?.id ?? null,
            attendanceDate: adj.attendanceDate,
            checkInAt: checkIn,
            checkOutAt: checkOut,
            workedMinutes,
            lateMinutes,
            earlyDepartureMinutes,
            overtimeMinutes,
            status: finalStatus,
            source: AttendanceSource.ADJUSTMENT,
            notes: `Adjusted: ${adj.reason}`,
          },
        });
      }

      return reviewed;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: approve ? 'ATTENDANCE_ADJUSTMENT_APPROVED' : 'ATTENDANCE_ADJUSTMENT_REJECTED',
      entityType: 'AttendanceAdjustment',
      entityId: id,
      beforeData: { status: adj.status },
      afterData: { status: updated.status, comments: dto.comments },
    });

    const emp = await this.prisma.employee.findUnique({
      where: { id: adj.employeeId },
      select: { userId: true },
    });
    if (emp?.userId) {
      await this.notifications.notify({
        userId: emp.userId,
        category: 'ATTENDANCE',
        title: `Attendance correction ${approve ? 'approved' : 'rejected'}`,
        message: `Your attendance correction for ${adj.attendanceDate.toISOString().slice(0, 10)} was ${approve ? 'approved' : 'rejected'}.${dto.comments ? ` Note: ${dto.comments}` : ''}`,
        actionUrl: '/my-attendance',
        dedupeKey: `att-adj-rev:${id}`,
      });
    }

    return updated;
  }

  async hrDirectAdjust(dto: HrAdjustAttendanceDto, actor: AuthUserContext) {
    const attDate = new Date(dto.attendanceDate);
    const tz = await this.getCompanyTimezone();
    const shift = await this.getEffectiveShift(dto.employeeId, attDate);

    const checkIn = dto.checkInAt ? new Date(dto.checkInAt) : null;
    const checkOut = dto.checkOutAt ? new Date(dto.checkOutAt) : null;
    if (checkIn && checkOut && checkOut <= checkIn) {
      throw new BadRequestException('Check-out must be after check-in');
    }

    const metrics = checkIn
      ? this.computeAttendanceMetrics({
          checkInAt: checkIn,
          checkOutAt: checkOut,
          breakMinutes: 0,
          timeZone: tz,
          shift,
        })
      : { workedMinutes: 0, lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };

    const record = await this.prisma.attendanceRecord.upsert({
      where: {
        employeeId_attendanceDate: { employeeId: dto.employeeId, attendanceDate: attDate },
      },
      update: {
        checkInAt: checkIn,
        checkOutAt: checkOut,
        workedMinutes: metrics.workedMinutes,
        lateMinutes: metrics.lateMinutes,
        earlyDepartureMinutes: metrics.earlyDepartureMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        status: dto.status,
        source: AttendanceSource.MANUAL_HR,
        notes: dto.notes,
      },
      create: {
        employeeId: dto.employeeId,
        shiftId: shift?.id ?? null,
        attendanceDate: attDate,
        checkInAt: checkIn,
        checkOutAt: checkOut,
        workedMinutes: metrics.workedMinutes,
        lateMinutes: metrics.lateMinutes,
        earlyDepartureMinutes: metrics.earlyDepartureMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        status: dto.status,
        source: AttendanceSource.MANUAL_HR,
        notes: dto.notes,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_HR_ADJUSTED',
      entityType: 'AttendanceRecord',
      entityId: record.id,
      afterData: record,
    });

    return record;
  }
}

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Get('my-status')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get current logged-in employee attendance session for today' })
  myStatus(@CurrentUser() actor: AuthUserContext) {
    return this.service.getMyTodayStatus(actor);
  }

  @Post('check-in')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Check in with server-side timestamp' })
  checkIn(@Body() dto: CheckInOutDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.checkIn(dto, actor);
  }

  @Post('check-out')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Check out with server-side timestamp and calculate hours/overtime' })
  checkOut(@Body() dto: CheckInOutDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.checkOut(dto, actor);
  }

  @Post('break/start')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Start break during active attendance shift' })
  startBreak(@CurrentUser() actor: AuthUserContext) {
    return this.service.startBreak(actor);
  }

  @Post('break/end')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'End active break and record duration' })
  endBreak(@CurrentUser() actor: AuthUserContext) {
    return this.service.endBreak(actor);
  }

  @Get()
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List attendance records with RBAC scope filtering' })
  findAll(@Query() query: AttendanceQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Get('timesheet')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get monthly attendance timesheet with holidays and leaves' })
  timesheet(
    @Query('month') month: string,
    @Query('year') year: string,
    @Query('employeeId') employeeId: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    const now = new Date();
    return this.service.getMonthlyTimesheet(
      {
        month: month ? Number(month) : now.getUTCMonth() + 1,
        year: year ? Number(year) : now.getUTCFullYear(),
        employeeId,
      },
      actor,
    );
  }

  @Get('adjustments')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List attendance adjustment requests' })
  listAdjustments(@CurrentUser() actor: AuthUserContext) {
    return this.service.listAdjustments(actor);
  }

  @Post('adjustments')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit an attendance correction request' })
  submitAdjustment(@Body() dto: CreateAdjustmentDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.submitAdjustment(dto, actor);
  }

  @Post('adjustments/:id/approve')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Approve an attendance correction request' })
  approveAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdjustmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.reviewAdjustment(id, true, dto, actor);
  }

  @Post('adjustments/:id/reject')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.REJECT })
  @ApiOperation({ summary: 'Reject an attendance correction request' })
  rejectAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdjustmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.reviewAdjustment(id, false, dto, actor);
  }

  @Post('hr-adjust')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Direct HR attendance adjustment' })
  hrAdjust(@Body() dto: HrAdjustAttendanceDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.hrDirectAdjust(dto, actor);
  }
}

@Module({
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
