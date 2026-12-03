import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnomalyStatus,
  AttendanceMode,
  AvailabilityStatus,
  AvailabilityType,
  LeaveRequestStatus,
  OvertimeStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  ShiftSwapStatus,
} from '@prisma/client';
import { toCompanyDateString } from '@workforceos/shared';
import Decimal from 'decimal.js';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class WorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyScope: HierarchyScopeService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // ---- Employee Availability ----

  async listAvailability(
    query: { employeeId?: string; status?: AvailabilityStatus; availabilityType?: AvailabilityType },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'workforce',
      PermissionAction.READ,
    );

    const where: Prisma.EmployeeAvailabilityWhereInput = {};
    if (scopedIds) {
      where.employeeId = query.employeeId
        ? scopedIds.includes(query.employeeId)
          ? query.employeeId
          : '__none__'
        : { in: scopedIds };
    } else if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.status) where.status = query.status;
    if (query.availabilityType) where.availabilityType = query.availabilityType;

    return this.prisma.employeeAvailability.findMany({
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
        preferredShift: { select: { id: true, code: true, name: true, startTime: true, endTime: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async createAvailability(
    dto: {
      employeeId?: string;
      availabilityType: AvailabilityType;
      dayOfWeek?: number;
      startDate?: string;
      endDate?: string;
      preferredStartTime?: string;
      preferredEndTime?: string;
      preferredShiftId?: string;
      reason?: string;
      autoApprove?: boolean;
    },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'workforce', PermissionAction.CREATE);
    if (!scope) throw new ForbiddenException('Not authorized to submit availability');

    const targetEmployeeId =
      scope === PermissionScope.ALL && dto.employeeId ? dto.employeeId : actor.employeeId;
    if (!targetEmployeeId) throw new BadRequestException('Employee profile required');

    if (dto.dayOfWeek === undefined && (!dto.startDate || !dto.endDate)) {
      throw new BadRequestException('Provide either dayOfWeek (weekly pattern) or startDate & endDate');
    }
    if (dto.startDate && dto.endDate && dto.endDate < dto.startDate) {
      throw new BadRequestException('endDate cannot be earlier than startDate');
    }

    const canAutoApprove =
      Boolean(dto.autoApprove) && Boolean(hasPermission(actor, 'workforce', PermissionAction.APPROVE));

    const created = await this.prisma.employeeAvailability.create({
      data: {
        employeeId: targetEmployeeId,
        availabilityType: dto.availabilityType,
        dayOfWeek: dto.dayOfWeek ?? null,
        startDate: dto.startDate ? new Date(`${dto.startDate}T00:00:00.000Z`) : null,
        endDate: dto.endDate ? new Date(`${dto.endDate}T00:00:00.000Z`) : null,
        preferredStartTime: dto.preferredStartTime ?? null,
        preferredEndTime: dto.preferredEndTime ?? null,
        preferredShiftId: dto.preferredShiftId || null,
        reason: dto.reason ?? null,
        status: canAutoApprove ? AvailabilityStatus.APPROVED : AvailabilityStatus.PENDING,
        ...(canAutoApprove ? { reviewedByUserId: actor.userId, reviewedAt: new Date() } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            reportingManager: { select: { userId: true } },
          },
        },
        preferredShift: { select: { id: true, code: true, name: true } },
      },
    });

    if (created.status === AvailabilityStatus.PENDING && created.employee.reportingManager?.userId) {
      await this.notifications.notify({
        userId: created.employee.reportingManager.userId,
        category: 'WORKFORCE',
        title: `Availability update from ${created.employee.firstName} ${created.employee.lastName}`,
        message: `${dto.availabilityType} entry submitted for review.`,
        actionUrl: '/workforce/availability',
      });
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_AVAILABILITY_CREATED',
      entityType: 'EmployeeAvailability',
      entityId: created.id,
      afterData: { availabilityType: dto.availabilityType, status: created.status },
    });

    return created;
  }

  async decideAvailability(
    id: string,
    approve: boolean,
    comments: string | undefined,
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'workforce', PermissionAction.APPROVE);
    if (!scope) throw new ForbiddenException('Not authorized to approve availability');

    const item = await this.prisma.employeeAvailability.findUnique({
      where: { id },
      include: { employee: { select: { id: true, userId: true } } },
    });
    if (!item) throw new NotFoundException('Availability entry not found');

    if (scope !== PermissionScope.ALL) {
      const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
        actor,
        'workforce',
        PermissionAction.APPROVE,
      );
      if (scopedIds && !scopedIds.includes(item.employeeId)) {
        throw new ForbiddenException('Cannot approve availability outside your team scope');
      }
    }

    const updated = await this.prisma.employeeAvailability.update({
      where: { id },
      data: {
        status: approve ? AvailabilityStatus.APPROVED : AvailabilityStatus.REJECTED,
        reviewedByUserId: actor.userId,
        reviewedAt: new Date(),
        reviewComments: comments ?? null,
      },
    });

    if (item.employee.userId) {
      await this.notifications.notify({
        userId: item.employee.userId,
        category: 'WORKFORCE',
        title: approve ? 'Availability request approved' : 'Availability request rejected',
        message: comments || `Your ${item.availabilityType} schedule update was ${approve ? 'approved' : 'rejected'}.`,
        actionUrl: '/workforce/availability',
      });
    }

    return updated;
  }

  async deleteAvailability(id: string, actor: AuthUserContext) {
    const item = await this.prisma.employeeAvailability.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Availability entry not found');
    const canAdmin = hasPermission(actor, 'workforce', PermissionAction.APPROVE) === PermissionScope.ALL;
    if (!canAdmin && item.employeeId !== actor.employeeId) {
      throw new ForbiddenException('Cannot delete another employee availability entry');
    }
    return this.prisma.employeeAvailability.delete({ where: { id } });
  }

  async getDepartmentAvailabilityOverview(
    query: { departmentId?: string; fromDate?: string; days?: number },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'workforce',
      PermissionAction.READ,
    );

    const startStr = query.fromDate || toCompanyDateString(new Date());
    const start = new Date(`${startStr}T00:00:00.000Z`);
    const daysCount = Math.min(14, Math.max(1, query.days ?? 7));
    const end = new Date(start.getTime() + (daysCount - 1) * 86400000);

    const empWhere: Prisma.EmployeeWhereInput = { deletedAt: null, employmentStatus: { in: ['ACTIVE', 'PROBATION'] } };
    if (scopedIds) empWhere.id = { in: scopedIds };
    if (query.departmentId) empWhere.departmentId = query.departmentId;

    const employees = await this.prisma.employee.findMany({
      where: empWhere,
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { firstName: 'asc' },
      take: 60,
    });
    const empIds = employees.map((e) => e.id);

    const [availabilities, leaves, shifts] = await Promise.all([
      this.prisma.employeeAvailability.findMany({
        where: { employeeId: { in: empIds }, status: { not: AvailabilityStatus.REJECTED } },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: { in: empIds },
          status: LeaveRequestStatus.APPROVED,
          startDate: { lte: end },
          endDate: { gte: start },
        },
        include: { leaveType: { select: { code: true } } },
      }),
      this.prisma.employeeShiftAssignment.findMany({
        where: {
          employeeId: { in: empIds },
          effectiveFrom: { lte: end },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: start } }],
        },
        include: { shift: { select: { code: true, name: true } } },
      }),
    ]);

    const days: string[] = [];
    for (let i = 0; i < daysCount; i += 1) {
      days.push(new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
    }

    const summary = days.map((dateStr) => {
      const dt = new Date(`${dateStr}T00:00:00.000Z`);
      const dow = dt.getUTCDay();
      let available = 0;
      let unavailable = 0;
      let onLeave = 0;
      let preferred = 0;

      for (const emp of employees) {
        const hasLeave = leaves.some(
          (l) => l.employeeId === emp.id && l.startDate <= dt && l.endDate >= dt,
        );
        if (hasLeave) {
          onLeave += 1;
          continue;
        }
        const matched = availabilities.find(
          (av) =>
            av.employeeId === emp.id &&
            ((av.startDate && av.endDate && av.startDate <= dt && av.endDate >= dt) ||
              av.dayOfWeek === dow),
        );
        if (matched?.availabilityType === AvailabilityType.UNAVAILABLE) {
          unavailable += 1;
        } else if (matched?.availabilityType === AvailabilityType.PREFERRED) {
          preferred += 1;
          available += 1;
        } else {
          available += 1;
        }
      }

      return { date: dateStr, totalEmployees: employees.length, available, preferred, unavailable, onLeave };
    });

    return {
      days,
      summary,
      employees: employees.map((e) => ({
        ...e,
        shiftName: shifts.find((s) => s.employeeId === e.id)?.shift.name ?? null,
      })),
    };
  }

  // ---- V2.0 Advanced Workforce Analytics Dashboard ----

  async getWorkforceDashboard(
    query: {
      departmentId?: string;
      officeLocationId?: string;
      shiftId?: string;
      attendanceMode?: AttendanceMode;
      fromDate?: string;
      toDate?: string;
    },
    actor: AuthUserContext,
  ) {
    const mod = hasPermission(actor, 'workforce', PermissionAction.READ)
      ? 'workforce'
      : 'dashboard';
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      mod,
      PermissionAction.READ,
    );
    const todayStr = toCompanyDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const fromDate = query.fromDate
      ? new Date(`${query.fromDate}T00:00:00.000Z`)
      : new Date(todayDate.getTime() - 6 * 86400000);
    const toDate = query.toDate ? new Date(`${query.toDate}T00:00:00.000Z`) : todayDate;

    const empWhere: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      employmentStatus: { in: ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'] },
    };
    if (scopedIds) empWhere.id = { in: scopedIds };
    if (query.departmentId) empWhere.departmentId = query.departmentId;

    const employees = await this.prisma.employee.findMany({
      where: empWhere,
      select: { id: true },
    });
    const empIds = employees.map((e) => e.id);

    const attWhere: Prisma.AttendanceRecordWhereInput = {
      employeeId: { in: empIds },
      attendanceDate: { gte: fromDate, lte: toDate },
    };
    if (query.officeLocationId) attWhere.officeLocationId = query.officeLocationId;
    if (query.shiftId) attWhere.shiftId = query.shiftId;
    if (query.attendanceMode) attWhere.attendanceMode = query.attendanceMode;

    const [
      todayRecords,
      periodRecords,
      todayLeaves,
      openAnomalies,
      overtimeRecords,
      pendingOtRequests,
      pendingSwaps,
      devices,
      locations,
    ] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: {
          employeeId: { in: empIds },
          attendanceDate: todayDate,
          ...(query.officeLocationId ? { officeLocationId: query.officeLocationId } : {}),
          ...(query.shiftId ? { shiftId: query.shiftId } : {}),
          ...(query.attendanceMode ? { attendanceMode: query.attendanceMode } : {}),
        },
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
          officeLocation: { select: { id: true, code: true, name: true } },
          shift: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: attWhere,
        select: {
          attendanceDate: true,
          status: true,
          attendanceMode: true,
          verificationStatus: true,
        },
      }),
      this.prisma.leaveRequest.count({
        where: {
          employeeId: { in: empIds },
          status: LeaveRequestStatus.APPROVED,
          startDate: { lte: todayDate },
          endDate: { gte: todayDate },
        },
      }),
      this.prisma.attendanceAnomaly.findMany({
        where: {
          employeeId: { in: empIds },
          status: { in: [AnomalyStatus.OPEN, AnomalyStatus.UNDER_REVIEW, AnomalyStatus.ESCALATED] },
        },
        select: { id: true, anomalyType: true, severity: true, status: true },
      }),
      this.prisma.overtimeRecord.findMany({
        where: {
          employeeId: { in: empIds },
          workDate: { gte: fromDate, lte: toDate },
        },
      }),
      this.prisma.overtimeRequest.count({
        where: {
          employeeId: { in: empIds },
          status: { in: [OvertimeStatus.PENDING_MANAGER, OvertimeStatus.PENDING_HR] },
        },
      }),
      this.prisma.shiftSwapRequest.count({
        where: {
          requesterEmployeeId: { in: empIds },
          status: { in: [ShiftSwapStatus.PENDING_TARGET, ShiftSwapStatus.PENDING_MANAGER] },
        },
      }),
      this.prisma.biometricDevice.findMany({
        select: {
          id: true,
          code: true,
          name: true,
          provider: true,
          isActive: true,
          lastSyncAt: true,
          lastSyncStatus: true,
          lastSyncMessage: true,
        },
      }),
      this.prisma.officeLocation.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true, city: true, defaultRadiusMeters: true },
      }),
    ]);

    const presentToday = todayRecords.filter((r) =>
      ['PRESENT', 'LATE', 'HALF_DAY'].includes(r.status),
    ).length;
    const lateToday = todayRecords.filter((r) => r.status === 'LATE').length;
    const remoteHybridToday = todayRecords.filter((r) =>
      ['WFH', 'HYBRID', 'FIELD', 'CLIENT_SITE'].includes(r.attendanceMode),
    ).length;
    const outsideGeofenceToday = todayRecords.filter(
      (r) => r.verificationStatus === 'OUTSIDE_GEOFENCE',
    ).length;

    const modeCounts: Record<string, number> = {
      OFFICE: 0,
      WFH: 0,
      HYBRID: 0,
      FIELD: 0,
      CLIENT_SITE: 0,
    };
    const verificationCounts: Record<string, number> = {};
    const trendByDate = new Map<
      string,
      { date: string; present: number; late: number; remote: number; office: number }
    >();

    for (const r of periodRecords) {
      modeCounts[r.attendanceMode] = (modeCounts[r.attendanceMode] ?? 0) + 1;
      verificationCounts[r.verificationStatus] =
        (verificationCounts[r.verificationStatus] ?? 0) + 1;

      const dKey = r.attendanceDate.toISOString().slice(0, 10);
      const entry = trendByDate.get(dKey) ?? {
        date: dKey,
        present: 0,
        late: 0,
        remote: 0,
        office: 0,
      };
      if (r.status === 'LATE') entry.late += 1;
      if (['PRESENT', 'LATE', 'HALF_DAY'].includes(r.status)) entry.present += 1;
      if (r.attendanceMode === 'OFFICE') entry.office += 1;
      else entry.remote += 1;
      trendByDate.set(dKey, entry);
    }

    const anomalyByType: Record<string, number> = {};
    const anomalyBySeverity: Record<string, number> = {};
    for (const a of openAnomalies) {
      anomalyByType[a.anomalyType] = (anomalyByType[a.anomalyType] ?? 0) + 1;
      anomalyBySeverity[a.severity] = (anomalyBySeverity[a.severity] ?? 0) + 1;
    }

    let approvedOtHours = new Decimal(0);
    let unpaidOtHours = new Decimal(0);
    for (const ot of overtimeRecords) {
      approvedOtHours = approvedOtHours.plus(ot.approvedHours.toString());
      if (!ot.isPaid) unpaidOtHours = unpaidOtHours.plus(ot.effectivePayHours.toString());
    }

    return {
      asOfDate: todayStr,
      summary: {
        totalActiveEmployees: employees.length,
        presentToday,
        lateToday,
        remoteHybridToday,
        onLeaveToday: todayLeaves,
        outsideGeofenceToday,
        openAnomaliesCount: openAnomalies.length,
        pendingOvertimeRequests: pendingOtRequests,
        pendingShiftSwaps: pendingSwaps,
        approvedOvertimeHours: approvedOtHours.toFixed(2),
        unpaidOvertimeEffectiveHours: unpaidOtHours.toFixed(2),
      },
      modeCounts,
      verificationCounts,
      anomalyByType,
      anomalyBySeverity,
      biometrics: {
        totalDevices: devices.length,
        activeDevices: devices.filter((d) => d.isActive).length,
        failedDevices: devices.filter((d) => d.lastSyncStatus === 'FAILED').length,
        devices,
      },
      locations,
      dailyTrend: Array.from(trendByDate.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      todayRoster: todayRecords.slice(0, 25),
    };
  }

  // ---- Manager Workforce Portal ----

  async getManagerPortal(actor: AuthUserContext) {
    const mod = hasPermission(actor, 'workforce', PermissionAction.READ)
      ? 'workforce'
      : 'attendance';
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      mod,
      PermissionAction.READ,
    );
    const todayStr = toCompanyDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const empFilter = scopedIds ? { employeeId: { in: scopedIds } } : {};

    const [
      teamCount,
      todayAttendance,
      pendingOvertime,
      pendingSwaps,
      pendingAvailability,
      openAnomalies,
    ] = await Promise.all([
      this.prisma.employee.count({
        where: {
          ...(scopedIds ? { id: { in: scopedIds } } : {}),
          deletedAt: null,
          employmentStatus: { in: ['ACTIVE', 'PROBATION'] },
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: { ...empFilter, attendanceDate: todayDate },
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
          shift: { select: { name: true, startTime: true, endTime: true } },
          officeLocation: { select: { name: true, code: true } },
        },
        orderBy: { checkInAt: 'desc' },
      }),
      this.prisma.overtimeRequest.findMany({
        where: {
          ...empFilter,
          status: { in: [OvertimeStatus.PENDING_MANAGER, OvertimeStatus.PENDING_HR] },
        },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.shiftSwapRequest.findMany({
        where: {
          ...(scopedIds ? { requesterEmployeeId: { in: scopedIds } } : {}),
          status: { in: [ShiftSwapStatus.PENDING_TARGET, ShiftSwapStatus.PENDING_MANAGER] },
        },
        include: {
          requesterEmployee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          targetEmployee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          requesterShift: { select: { code: true, name: true } },
          targetShift: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.employeeAvailability.findMany({
        where: { ...empFilter, status: AvailabilityStatus.PENDING },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          preferredShift: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.attendanceAnomaly.findMany({
        where: {
          ...empFilter,
          status: { in: [AnomalyStatus.OPEN, AnomalyStatus.UNDER_REVIEW] },
        },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { detectedAt: 'desc' },
        take: 20,
      }),
    ]);

    return {
      date: todayStr,
      teamCount,
      todayAttendance,
      pendingOvertime,
      pendingSwaps,
      pendingAvailability,
      openAnomalies,
    };
  }
}
