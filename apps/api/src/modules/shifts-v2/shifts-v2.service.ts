import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AvailabilityStatus,
  AvailabilityType,
  LeaveRequestStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  ShiftPatternType,
  ShiftSwapStatus,
  ShiftSwapType,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';
import { ScheduleConflict, ShiftSchedulingEngine } from './shift-scheduling.engine';

@Injectable()
export class ShiftsV2Service {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyScope: HierarchyScopeService,
    private readonly engine: ShiftSchedulingEngine,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // ---- Shift Patterns ----

  async listPatterns() {
    return this.prisma.shiftPattern.findMany({
      include: {
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { shifts: true, assignments: true } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async createPattern(dto: any, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.CREATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can create global shift patterns');
    }
    const code = String(
      dto.code || `PAT-${Date.now().toString(36)}`,
    ).trim().toUpperCase();
    const dup = await this.prisma.shiftPattern.findUnique({ where: { code } });
    if (dup) throw new ConflictException(`Shift pattern code ${code} already exists`);

    const created = await this.prisma.shiftPattern.create({
      data: {
        code,
        name: dto.name,
        patternType: dto.patternType ?? ShiftPatternType.FIXED,
        description: dto.description ?? null,
        minStaffPerShift: dto.minStaffPerShift ?? 1,
        minRestHours: dto.minRestHours ?? 11,
        rotationCycleDays: dto.rotationCycleDays ?? null,
        shiftSequenceIds: (dto.shiftSequenceIds ?? []) as Prisma.InputJsonValue,
        splitSegments: dto.splitSegments ? (dto.splitSegments as Prisma.InputJsonValue) : undefined,
        departmentId: dto.departmentId || null,
        isActive: dto.isActive ?? true,
      },
      include: { department: { select: { id: true, code: true, name: true } } },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_PATTERN_CREATED',
      entityType: 'ShiftPattern',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async updatePattern(id: string, dto: any, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.UPDATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can modify global shift patterns');
    }
    const existing = await this.prisma.shiftPattern.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Shift pattern not found');
    const updated = await this.prisma.shiftPattern.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.patternType !== undefined ? { patternType: dto.patternType } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.minStaffPerShift !== undefined ? { minStaffPerShift: dto.minStaffPerShift } : {}),
        ...(dto.minRestHours !== undefined ? { minRestHours: dto.minRestHours } : {}),
        ...(dto.rotationCycleDays !== undefined ? { rotationCycleDays: dto.rotationCycleDays } : {}),
        ...(dto.shiftSequenceIds !== undefined
          ? { shiftSequenceIds: dto.shiftSequenceIds as Prisma.InputJsonValue }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_PATTERN_UPDATED',
      entityType: 'ShiftPattern',
      entityId: id,
      afterData: dto,
    });
    return updated;
  }

  async deletePattern(id: string, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.DELETE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can deactivate shift patterns');
    }
    const existing = await this.prisma.shiftPattern.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Shift pattern not found');
    return this.prisma.shiftPattern.update({ where: { id }, data: { isActive: false } });
  }

  // ---- Bulk & Conflict-Checked Assignment ----

  async bulkAssignShifts(
    dto: {
      shiftId: string;
      patternId?: string;
      departmentId?: string;
      employeeIds?: string[];
      effectiveFrom: string;
      effectiveTo?: string;
      notes?: string;
      overrideConflicts?: boolean;
      replaceOpenEnded?: boolean;
    },
    actor: AuthUserContext,
  ) {
    const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId } });
    if (!shift) throw new NotFoundException('Shift not found');

    const effectiveFrom = new Date(`${dto.effectiveFrom}T00:00:00.000Z`);
    const effectiveTo = dto.effectiveTo ? new Date(`${dto.effectiveTo}T00:00:00.000Z`) : null;
    if (effectiveTo && effectiveTo < effectiveFrom) {
      throw new BadRequestException('effectiveTo cannot precede effectiveFrom');
    }

    let targetEmployees = [];
    if (dto.employeeIds && dto.employeeIds.length > 0) {
      targetEmployees = await this.prisma.employee.findMany({
        where: { id: { in: dto.employeeIds }, deletedAt: null },
      });
    } else if (dto.departmentId) {
      targetEmployees = await this.prisma.employee.findMany({
        where: { departmentId: dto.departmentId, deletedAt: null, employmentStatus: { in: ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'] } },
      });
    } else {
      throw new BadRequestException('Provide employeeIds or departmentId for bulk assignment');
    }

    if (targetEmployees.length === 0) {
      throw new BadRequestException('No matching active employees found');
    }

    const visibleIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'shifts',
      PermissionAction.UPDATE,
    );
    if (visibleIds !== null) {
      const outside = targetEmployees.filter((emp) => !visibleIds.includes(emp.id));
      if (outside.length > 0) {
        throw new ForbiddenException('Not authorized to assign shifts outside your reporting hierarchy');
      }
    }

    const globalPolicy = await this.prisma.workforcePolicy.findFirst({
      where: { departmentId: null, isActive: true },
    });
    const minRestHours = Math.max(
      shift.minRestHoursBefore,
      globalPolicy?.minRestHoursBetweenShifts ?? 11,
    );

    const checkWindowEnd = effectiveTo ?? new Date(effectiveFrom.getTime() + 14 * 86400000);
    const holidays = await this.prisma.holiday.findMany({
      where: { isActive: true, date: { gte: effectiveFrom, lte: checkWindowEnd } },
    });

    const allConflicts: ScheduleConflict[] = [];
    const createdIds: string[] = [];

    for (const emp of targetEmployees) {
      const [existingAssignments, approvedLeaves, unavailabilities] = await Promise.all([
        this.prisma.employeeShiftAssignment.findMany({
          where: {
            employeeId: emp.id,
            ...(dto.replaceOpenEnded ? { effectiveTo: { not: null } } : {}),
          },
          include: { shift: true },
        }),
        this.prisma.leaveRequest.findMany({
          where: {
            employeeId: emp.id,
            status: LeaveRequestStatus.APPROVED,
            startDate: { lte: checkWindowEnd },
            endDate: { gte: effectiveFrom },
          },
          include: { leaveType: { select: { name: true } } },
        }),
        this.prisma.employeeAvailability.findMany({
          where: {
            employeeId: emp.id,
            availabilityType: AvailabilityType.UNAVAILABLE,
            status: { not: AvailabilityStatus.REJECTED },
          },
        }),
      ]);

      const conflicts = this.engine.evaluateAssignmentConflicts({
        employeeId: emp.id,
        targetShift: shift,
        effectiveFrom,
        effectiveTo,
        minRestHours,
        existingAssignments,
        approvedLeaves: approvedLeaves.map((l) => ({
          startDate: l.startDate,
          endDate: l.endDate,
          leaveTypeName: l.leaveType.name,
        })),
        holidays: holidays.map((h) => ({ date: h.date, name: h.name })),
        unavailabilities,
      });

      allConflicts.push(...conflicts);
      const blocking = conflicts.filter((c) => c.severity === 'BLOCKING');
      if (blocking.length > 0 && !dto.overrideConflicts) {
        throw new ConflictException({
          message: `Scheduling conflict detected for ${emp.firstName} ${emp.lastName}: ${blocking[0].message}`,
          conflicts,
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const emp of targetEmployees) {
        if (dto.replaceOpenEnded) {
          const dayBefore = new Date(effectiveFrom.getTime() - 86400000);
          await tx.employeeShiftAssignment.updateMany({
            where: {
              employeeId: emp.id,
              effectiveTo: null,
              effectiveFrom: { lt: effectiveFrom },
            },
            data: { effectiveTo: dayBefore },
          });
        }
        const a = await tx.employeeShiftAssignment.create({
          data: {
            employeeId: emp.id,
            shiftId: shift.id,
            departmentId: dto.departmentId ?? emp.departmentId,
            patternId: dto.patternId ?? shift.patternId ?? null,
            effectiveFrom,
            effectiveTo,
            notes: dto.notes ?? null,
          },
        });
        createdIds.push(a.id);
      }
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFTS_BULK_ASSIGNED',
      entityType: 'EmployeeShiftAssignment',
      afterData: {
        shiftId: shift.id,
        assignedCount: createdIds.length,
        conflictCount: allConflicts.length,
      },
    });

    for (const emp of targetEmployees) {
      if (emp.userId) {
        await this.notifications.notify({
          userId: emp.userId,
          category: 'SHIFT',
          title: `Shift updated: ${shift.name}`,
          message: `You have been scheduled on ${shift.name} (${shift.startTime}–${shift.endTime}) starting ${dto.effectiveFrom}.`,
          actionUrl: '/shifts/schedule',
        });
      }
    }

    return {
      assignedCount: createdIds.length,
      assignmentIds: createdIds,
      conflicts: allConflicts,
    };
  }

  // ---- Weekly / Monthly Shift Calendar & Staffing Check ----

  async getShiftCalendar(
    query: { fromDate?: string; toDate?: string; departmentId?: string; employeeId?: string },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'shifts',
      PermissionAction.READ,
    );

    const startStr = query.fromDate || new Date().toISOString().slice(0, 10);
    const start = new Date(`${startStr}T00:00:00.000Z`);
    const end = query.toDate
      ? new Date(`${query.toDate}T00:00:00.000Z`)
      : new Date(start.getTime() + 6 * 86400000);

    const dayDiff = Math.round((end.getTime() - start.getTime()) / 86400000);
    if (dayDiff < 0 || dayDiff > 45) {
      throw new BadRequestException('Calendar window must be between 1 and 45 days');
    }

    const empWhere: Prisma.EmployeeWhereInput = { deletedAt: null };
    if (scopedIds) {
      empWhere.id = query.employeeId
        ? scopedIds.includes(query.employeeId)
          ? query.employeeId
          : '__none__'
        : { in: scopedIds };
    } else if (query.employeeId) {
      empWhere.id = query.employeeId;
    }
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
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 80,
    });

    const empIds = employees.map((e) => e.id);
    const [assignments, leaves, holidays, availabilities, patterns] = await Promise.all([
      this.prisma.employeeShiftAssignment.findMany({
        where: {
          employeeId: { in: empIds },
          effectiveFrom: { lte: end },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: start } }],
        },
        include: { shift: true },
        orderBy: { effectiveFrom: 'desc' },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: { in: empIds },
          status: LeaveRequestStatus.APPROVED,
          startDate: { lte: end },
          endDate: { gte: start },
        },
        include: { leaveType: { select: { code: true, name: true } } },
      }),
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: start, lte: end } },
      }),
      this.prisma.employeeAvailability.findMany({
        where: { employeeId: { in: empIds }, status: { not: AvailabilityStatus.REJECTED } },
      }),
      this.prisma.shiftPattern.findMany({ where: { isActive: true } }),
    ]);

    const days: string[] = [];
    for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
      days.push(d.toISOString().slice(0, 10));
    }

    const holidayByDate = new Map(holidays.map((h) => [h.date.toISOString().slice(0, 10), h.name]));
    const minStaffRequired = patterns.reduce((min, p) => Math.max(min, p.minStaffPerShift), 1);

    const rows = employees.map((emp) => {
      const empAssigns = assignments.filter((a) => a.employeeId === emp.id);
      const empLeaves = leaves.filter((l) => l.employeeId === emp.id);
      const empAvails = availabilities.filter((av) => av.employeeId === emp.id);

      const cells = days.map((dateStr) => {
        const dt = new Date(`${dateStr}T00:00:00.000Z`);
        const dow = dt.getUTCDay();
        const assign = empAssigns.find(
          (a) =>
            a.effectiveFrom.getTime() <= dt.getTime() &&
            (!a.effectiveTo || a.effectiveTo.getTime() >= dt.getTime()),
        );
        const leave = empLeaves.find(
          (l) => l.startDate.getTime() <= dt.getTime() && l.endDate.getTime() >= dt.getTime(),
        );
        const unavail = empAvails.find(
          (av) =>
            av.availabilityType === AvailabilityType.UNAVAILABLE &&
            ((av.startDate &&
              av.endDate &&
              av.startDate.getTime() <= dt.getTime() &&
              av.endDate.getTime() >= dt.getTime()) ||
              av.dayOfWeek === dow),
        );
        const holidayName = holidayByDate.get(dateStr) ?? null;
        const offDays = Array.isArray(assign?.shift?.weeklyOffDays)
          ? (assign!.shift.weeklyOffDays as number[])
          : [0, 6];

        return {
          date: dateStr,
          shift: assign
            ? {
                id: assign.shift.id,
                code: assign.shift.code,
                name: assign.shift.name,
                startTime: assign.shift.startTime,
                endTime: assign.shift.endTime,
                shiftType: assign.shift.shiftType,
                isOvernight: assign.shift.isOvernight,
              }
            : null,
          isWeeklyOff: offDays.includes(dow),
          holidayName,
          leaveCode: leave?.leaveType?.code ?? null,
          isUnavailable: Boolean(unavail),
        };
      });

      return { employee: emp, cells };
    });

    const dailyCoverage = days.map((dateStr, idx) => {
      const scheduledActive = rows.filter(
        (r) => r.cells[idx].shift && !r.cells[idx].isWeeklyOff && !r.cells[idx].leaveCode && !r.cells[idx].holidayName,
      ).length;
      return {
        date: dateStr,
        scheduledCount: scheduledActive,
        minStaffTarget: Math.min(minStaffRequired, rows.length),
        understaffed: rows.length > 0 && scheduledActive < Math.min(minStaffRequired, rows.length),
      };
    });

    return { fromDate: days[0], toDate: days[days.length - 1], days, rows, dailyCoverage };
  }

  // ---- Shift Swaps & Replacements ----

  async listSwapRequests(actor: AuthUserContext) {
    const mod = hasPermission(actor, 'workforce', PermissionAction.READ)
      ? 'workforce'
      : 'shifts';
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      mod,
      PermissionAction.READ,
    );

    const where: Prisma.ShiftSwapRequestWhereInput = {};
    if (scopedIds) {
      where.OR = [
        { requesterEmployeeId: { in: scopedIds } },
        { targetEmployeeId: { in: scopedIds } },
      ];
    }

    return this.prisma.shiftSwapRequest.findMany({
      where,
      include: {
        requesterEmployee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } },
        },
        targetEmployee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } },
        },
        requesterShift: { select: { id: true, code: true, name: true, startTime: true, endTime: true } },
        targetShift: { select: { id: true, code: true, name: true, startTime: true, endTime: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createSwapRequest(
    dto: {
      requestType?: ShiftSwapType;
      targetEmployeeId?: string;
      requesterShiftId: string;
      targetShiftId?: string;
      swapDate: string;
      reason: string;
    },
    actor: AuthUserContext,
  ) {
    if (!actor.employeeId) throw new ForbiddenException('Employee profile required');
    if (dto.targetEmployeeId && dto.targetEmployeeId === actor.employeeId) {
      throw new BadRequestException('Cannot request a shift swap with yourself');
    }

    const reqType = dto.requestType ?? (dto.targetEmployeeId ? ShiftSwapType.SWAP : ShiftSwapType.REPLACEMENT);
    const swapDate = new Date(`${dto.swapDate}T00:00:00.000Z`);

    const initialStatus =
      reqType === ShiftSwapType.SWAP && dto.targetEmployeeId
        ? ShiftSwapStatus.PENDING_TARGET
        : ShiftSwapStatus.PENDING_MANAGER;

    const created = await this.prisma.shiftSwapRequest.create({
      data: {
        requestType: reqType,
        requesterEmployeeId: actor.employeeId,
        targetEmployeeId: dto.targetEmployeeId || null,
        requesterShiftId: dto.requesterShiftId,
        targetShiftId: dto.targetShiftId || null,
        swapDate,
        reason: dto.reason,
        status: initialStatus,
      },
      include: {
        requesterEmployee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        targetEmployee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, userId: true } },
        requesterShift: { select: { id: true, code: true, name: true } },
        targetShift: { select: { id: true, code: true, name: true } },
      },
    });

    if (created.targetEmployee?.userId) {
      await this.notifications.notify({
        userId: created.targetEmployee.userId,
        category: 'SHIFT',
        title: 'New shift swap invitation',
        message: `${created.requesterEmployee.firstName} ${created.requesterEmployee.lastName} requested a shift swap for ${dto.swapDate}.`,
        actionUrl: '/shifts/swaps',
      });
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_SWAP_CREATED',
      entityType: 'ShiftSwapRequest',
      entityId: created.id,
      afterData: created,
    });

    return created;
  }

  async respondToSwap(id: string, accept: boolean, actor: AuthUserContext) {
    const swap = await this.prisma.shiftSwapRequest.findUnique({
      where: { id },
      include: { requesterEmployee: { select: { userId: true, firstName: true, lastName: true } } },
    });
    if (!swap) throw new NotFoundException('Shift swap request not found');
    if (swap.targetEmployeeId !== actor.employeeId) {
      throw new ForbiddenException('Only the target coworker can respond to this swap');
    }
    if (swap.status !== ShiftSwapStatus.PENDING_TARGET) {
      throw new BadRequestException('Swap request is not awaiting target response');
    }

    const nextStatus = accept ? ShiftSwapStatus.PENDING_MANAGER : ShiftSwapStatus.REJECTED;
    const updated = await this.prisma.shiftSwapRequest.update({
      where: { id },
      data: { status: nextStatus, targetRespondedAt: new Date() },
    });

    if (swap.requesterEmployee.userId) {
      await this.notifications.notify({
        userId: swap.requesterEmployee.userId,
        category: 'SHIFT',
        title: accept ? 'Coworker accepted shift swap (pending manager)' : 'Shift swap declined',
        message: accept
          ? 'Your swap request is now waiting for manager/HR approval.'
          : 'Your coworker declined the requested shift swap.',
        actionUrl: '/shifts/swaps',
      });
    }

    return updated;
  }

  async decideSwapRequest(
    id: string,
    approve: boolean,
    comments: string | undefined,
    actor: AuthUserContext,
  ) {
    const scope =
      hasPermission(actor, 'workforce', PermissionAction.APPROVE) ||
      hasPermission(actor, 'shifts', PermissionAction.APPROVE);
    if (!scope) throw new ForbiddenException('Not authorized to approve shift swaps');

    const swap = await this.prisma.shiftSwapRequest.findUnique({
      where: { id },
      include: {
        requesterEmployee: { select: { id: true, userId: true, departmentId: true } },
        targetEmployee: { select: { id: true, userId: true, departmentId: true } },
      },
    });
    if (!swap) throw new NotFoundException('Shift swap request not found');

    if (scope !== PermissionScope.ALL) {
      const mod = hasPermission(actor, 'workforce', PermissionAction.APPROVE)
        ? 'workforce'
        : 'shifts';
      const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
        actor,
        mod,
        PermissionAction.APPROVE,
      );
      if (scopedIds && !scopedIds.includes(swap.requesterEmployeeId)) {
        throw new ForbiddenException('Cannot decide shift swaps outside your team/department scope');
      }
    }

    if (
      swap.status !== ShiftSwapStatus.PENDING_MANAGER &&
      swap.status !== ShiftSwapStatus.PENDING_TARGET
    ) {
      throw new BadRequestException('Shift swap request is already finalized');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (approve) {
        if (swap.targetShiftId) {
          await tx.employeeShiftAssignment.create({
            data: {
              employeeId: swap.requesterEmployeeId,
              shiftId: swap.targetShiftId,
              departmentId: swap.requesterEmployee.departmentId,
              effectiveFrom: swap.swapDate,
              effectiveTo: swap.swapDate,
              notes: `Approved swap #${swap.id.slice(0, 8)}`,
            },
          });
        }
        if (swap.targetEmployeeId) {
          await tx.employeeShiftAssignment.create({
            data: {
              employeeId: swap.targetEmployeeId,
              shiftId: swap.requesterShiftId,
              departmentId: swap.targetEmployee?.departmentId ?? null,
              effectiveFrom: swap.swapDate,
              effectiveTo: swap.swapDate,
              notes: `Approved replacement/swap #${swap.id.slice(0, 8)}`,
            },
          });
        }
      }

      return tx.shiftSwapRequest.update({
        where: { id },
        data: {
          status: approve ? ShiftSwapStatus.APPROVED : ShiftSwapStatus.REJECTED,
          reviewedByUserId: actor.userId,
          reviewedAt: new Date(),
          reviewComments: comments ?? null,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: approve ? 'SHIFT_SWAP_APPROVED' : 'SHIFT_SWAP_REJECTED',
      entityType: 'ShiftSwapRequest',
      entityId: id,
      afterData: { status: updated.status, comments },
    });

    for (const userId of [swap.requesterEmployee.userId, swap.targetEmployee?.userId]) {
      if (userId) {
        await this.notifications.notify({
          userId,
          category: 'SHIFT',
          title: approve ? 'Shift swap approved' : 'Shift swap rejected',
          message: comments || (approve ? 'Shift schedule updated for swap date.' : 'Swap request rejected.'),
          actionUrl: '/shifts/swaps',
        });
      }
    }

    return updated;
  }
}
