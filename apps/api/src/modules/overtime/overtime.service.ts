import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OvertimeCategory,
  OvertimeStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { parseTimeToMinutes } from '@workforceos/shared';
import Decimal from 'decimal.js';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';
import {
  computeOvertimeMetrics,
  resolveCategoryMultiplier,
  validateOvertimeLimits,
} from './overtime-calculator';

@Injectable()
export class OvertimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyScope: HierarchyScopeService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async getPolicy(departmentId?: string | null) {
    const dept = departmentId
      ? await this.prisma.workforcePolicy.findFirst({ where: { departmentId, isActive: true } })
      : null;
    const global =
      dept ??
      (await this.prisma.workforcePolicy.findFirst({
        where: { departmentId: null, isActive: true },
        orderBy: { createdAt: 'asc' },
      }));

    return {
      maxDailyOvertimeMinutes: global?.maxDailyOvertimeMinutes ?? 240,
      maxMonthlyOvertimeMinutes: global?.maxMonthlyOvertimeMinutes ?? 3000,
      defaultOvertimeMultiplier: global?.defaultOvertimeMultiplier?.toString() ?? '1.50',
      holidayOvertimeMultiplier: global?.holidayOvertimeMultiplier?.toString() ?? '2.00',
      weekendOvertimeMultiplier: global?.weekendOvertimeMultiplier?.toString() ?? '2.00',
      requireDualOvertimeApproval: global?.requireDualOvertimeApproval ?? true,
    };
  }

  async listRequests(
    query: { status?: OvertimeStatus; category?: OvertimeCategory; employeeId?: string; page?: number; limit?: number },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'overtime',
      PermissionAction.READ,
    );

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const where: Prisma.OvertimeRequestWhereInput = {};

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
    if (query.category) where.category = query.category;

    const [rows, total] = await Promise.all([
      this.prisma.overtimeRequest.findMany({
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
          overtimeRecord: {
            select: { id: true, isPaid: true, paidPayrollRunId: true, effectivePayHours: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.overtimeRequest.count({ where }),
    ]);

    return {
      data: rows,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createRequest(
    dto: {
      employeeId?: string;
      workDate: string;
      startTime?: string;
      endTime?: string;
      requestedMinutes?: number;
      category?: OvertimeCategory;
      reason: string;
    },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'overtime', PermissionAction.CREATE);
    if (!scope) throw new ForbiddenException('Not authorized to request overtime');

    const targetEmployeeId =
      scope === PermissionScope.ALL && dto.employeeId ? dto.employeeId : actor.employeeId;
    if (!targetEmployeeId) throw new BadRequestException('Employee profile required');

    const employee = await this.prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      include: { reportingManager: { include: { user: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    let requestedMinutes = dto.requestedMinutes ?? 0;
    if (!requestedMinutes && dto.startTime && dto.endTime) {
      const s = parseTimeToMinutes(dto.startTime);
      const e = parseTimeToMinutes(dto.endTime);
      requestedMinutes = e >= s ? e - s : 1440 - s + e;
    }

    const workDate = new Date(`${dto.workDate}T00:00:00.000Z`);
    const monthStart = new Date(Date.UTC(workDate.getUTCFullYear(), workDate.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(workDate.getUTCFullYear(), workDate.getUTCMonth() + 1, 0));

    const existingMonthly = await this.prisma.overtimeRequest.findMany({
      where: {
        employeeId: targetEmployeeId,
        workDate: { gte: monthStart, lte: monthEnd },
        status: { in: [OvertimeStatus.PENDING_MANAGER, OvertimeStatus.PENDING_HR, OvertimeStatus.APPROVED] },
      },
      select: { requestedMinutes: true, approvedMinutes: true },
    });
    const existingMonthlyMinutes = existingMonthly.reduce(
      (sum, r) => sum + (r.approvedMinutes ?? r.requestedMinutes),
      0,
    );

    const policy = await this.getPolicy(employee.departmentId);
    validateOvertimeLimits({
      requestedMinutes,
      existingMonthlyMinutes,
      maxDailyMinutes: policy.maxDailyOvertimeMinutes,
      maxMonthlyMinutes: policy.maxMonthlyOvertimeMinutes,
    });

    const category = dto.category ?? OvertimeCategory.WEEKDAY;
    const multiplier = resolveCategoryMultiplier(category, policy);

    const linkedAttendance = await this.prisma.attendanceRecord.findUnique({
      where: { employeeId_attendanceDate: { employeeId: targetEmployeeId, attendanceDate: workDate } },
      select: { id: true },
    });

    const created = await this.prisma.overtimeRequest.create({
      data: {
        employeeId: targetEmployeeId,
        attendanceRecordId: linkedAttendance?.id ?? null,
        workDate,
        startTime: dto.startTime ?? null,
        endTime: dto.endTime ?? null,
        requestedMinutes,
        category,
        multiplier: new Decimal(multiplier).toDecimalPlaces(2).toString(),
        reason: dto.reason,
        status: OvertimeStatus.PENDING_MANAGER,
      },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
    });

    if (employee.reportingManager?.userId) {
      await this.notifications.notify({
        userId: employee.reportingManager.userId,
        category: 'ATTENDANCE',
        title: `Overtime approval needed: ${employee.firstName} ${employee.lastName}`,
        message: `${requestedMinutes} mins (${category}) requested for ${dto.workDate}.`,
        actionUrl: '/overtime',
      });
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OVERTIME_REQUEST_CREATED',
      entityType: 'OvertimeRequest',
      entityId: created.id,
      afterData: created,
    });

    return created;
  }

  async managerApprove(
    id: string,
    dto: { approvedMinutes?: number; comments?: string },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'overtime', PermissionAction.APPROVE);
    if (!scope) throw new ForbiddenException('Not authorized to approve overtime');

    const req = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!req) throw new NotFoundException('Overtime request not found');
    if (req.status !== OvertimeStatus.PENDING_MANAGER) {
      throw new BadRequestException('Request is not in PENDING_MANAGER stage');
    }

    if (scope !== PermissionScope.ALL) {
      const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
        actor,
        'overtime',
        PermissionAction.APPROVE,
      );
      if (scopedIds && !scopedIds.includes(req.employeeId)) {
        throw new ForbiddenException('Cannot approve overtime outside your reporting scope');
      }
      if (req.employeeId === actor.employeeId) {
        throw new ForbiddenException('Managers cannot approve their own overtime requests');
      }
    }

    const policy = await this.getPolicy(req.employee.departmentId);
    const approvedMinutes = dto.approvedMinutes ?? req.requestedMinutes;
    if (approvedMinutes <= 0 || approvedMinutes > policy.maxDailyOvertimeMinutes) {
      throw new BadRequestException(
        `Approved minutes must be between 1 and ${policy.maxDailyOvertimeMinutes}`,
      );
    }

    if (policy.requireDualOvertimeApproval) {
      const updated = await this.prisma.overtimeRequest.update({
        where: { id },
        data: {
          status: OvertimeStatus.PENDING_HR,
          approvedMinutes,
          managerApprovedById: actor.userId,
          managerApprovedAt: new Date(),
          reviewComments: dto.comments ?? req.reviewComments,
        },
      });

      await this.auditLogs.log({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'OVERTIME_MANAGER_APPROVED',
        entityType: 'OvertimeRequest',
        entityId: id,
        afterData: { status: updated.status, approvedMinutes },
      });

      return updated;
    }

    return this.finalizeOvertimeApproval(req, approvedMinutes, dto.comments, actor, true);
  }

  async hrApprove(
    id: string,
    dto: { approvedMinutes?: number; comments?: string },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'overtime', PermissionAction.APPROVE);
    if (scope !== PermissionScope.ALL) {
      throw new ForbiddenException('HR / All-scope approval permission required for final overtime approval');
    }

    const req = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!req) throw new NotFoundException('Overtime request not found');
    if (
      req.status !== OvertimeStatus.PENDING_HR &&
      req.status !== OvertimeStatus.PENDING_MANAGER
    ) {
      throw new BadRequestException('Overtime request cannot be approved in its current state');
    }

    const policy = await this.getPolicy(req.employee.departmentId);
    const approvedMinutes = dto.approvedMinutes ?? req.approvedMinutes ?? req.requestedMinutes;
    if (approvedMinutes <= 0 || approvedMinutes > policy.maxDailyOvertimeMinutes) {
      throw new BadRequestException(
        `Approved minutes must be between 1 and ${policy.maxDailyOvertimeMinutes}`,
      );
    }

    return this.finalizeOvertimeApproval(req, approvedMinutes, dto.comments, actor, false);
  }

  private async finalizeOvertimeApproval(
    req: any,
    approvedMinutes: number,
    comments: string | undefined,
    actor: AuthUserContext,
    isManagerSingleStage: boolean,
  ) {
    const { approvedHours, effectivePayHours } = computeOvertimeMetrics(
      approvedMinutes,
      req.multiplier.toString(),
    );
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedReq = await tx.overtimeRequest.update({
        where: { id: req.id },
        data: {
          status: OvertimeStatus.APPROVED,
          approvedMinutes,
          ...(isManagerSingleStage
            ? { managerApprovedById: actor.userId, managerApprovedAt: now }
            : {}),
          hrApprovedById: actor.userId,
          hrApprovedAt: now,
          reviewComments: comments ?? req.reviewComments,
        },
      });

      const otRec = await tx.overtimeRecord.upsert({
        where: { overtimeRequestId: req.id },
        update: {
          approvedMinutes,
          approvedHours: new Prisma.Decimal(approvedHours),
          effectivePayHours: new Prisma.Decimal(effectivePayHours),
        },
        create: {
          overtimeRequestId: req.id,
          employeeId: req.employeeId,
          attendanceRecordId: req.attendanceRecordId,
          workDate: req.workDate,
          approvedMinutes,
          approvedHours: new Prisma.Decimal(approvedHours),
          category: req.category,
          multiplier: req.multiplier,
          effectivePayHours: new Prisma.Decimal(effectivePayHours),
          isPaid: false,
        },
      });

      return { ...updatedReq, overtimeRecord: otRec };
    });

    if (req.employee?.userId) {
      await this.notifications.notify({
        userId: req.employee.userId,
        category: 'ATTENDANCE',
        title: 'Overtime request approved',
        message: `${approvedHours} hrs (${req.category}) approved and queued for payroll.`,
        actionUrl: '/overtime',
      });
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OVERTIME_APPROVED',
      entityType: 'OvertimeRequest',
      entityId: req.id,
      afterData: { approvedMinutes, approvedHours, effectivePayHours },
    });

    return updated;
  }

  async rejectRequest(
    id: string,
    dto: { comments?: string },
    actor: AuthUserContext,
  ) {
    const scope = hasPermission(actor, 'overtime', PermissionAction.REJECT);
    if (!scope) throw new ForbiddenException('Not authorized to reject overtime');

    const req = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: { select: { userId: true } } },
    });
    if (!req) throw new NotFoundException('Overtime request not found');
    if (
      req.status !== OvertimeStatus.PENDING_MANAGER &&
      req.status !== OvertimeStatus.PENDING_HR
    ) {
      throw new BadRequestException('Only pending overtime requests can be rejected');
    }

    if (scope !== PermissionScope.ALL) {
      const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
        actor,
        'overtime',
        PermissionAction.REJECT,
      );
      if (scopedIds && !scopedIds.includes(req.employeeId)) {
        throw new ForbiddenException('Cannot reject overtime outside your scope');
      }
    }

    const updated = await this.prisma.overtimeRequest.update({
      where: { id },
      data: {
        status: OvertimeStatus.REJECTED,
        rejectedById: actor.userId,
        rejectedAt: new Date(),
        reviewComments: dto.comments ?? null,
      },
    });

    if (req.employee.userId) {
      await this.notifications.notify({
        userId: req.employee.userId,
        category: 'ATTENDANCE',
        title: 'Overtime request rejected',
        message: dto.comments || 'Your overtime request was rejected.',
        actionUrl: '/overtime',
      });
    }

    return updated;
  }

  async cancelRequest(id: string, actor: AuthUserContext) {
    const req = await this.prisma.overtimeRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundException('Overtime request not found');
    if (req.employeeId !== actor.employeeId) {
      throw new ForbiddenException('Only the requesting employee can cancel');
    }
    if (
      req.status !== OvertimeStatus.PENDING_MANAGER &&
      req.status !== OvertimeStatus.PENDING_HR
    ) {
      throw new BadRequestException('Only pending overtime requests can be cancelled');
    }
    return this.prisma.overtimeRequest.update({
      where: { id },
      data: { status: OvertimeStatus.CANCELLED },
    });
  }

  async listRecords(
    query: { isPaid?: string; employeeId?: string },
    actor: AuthUserContext,
  ) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'overtime',
      PermissionAction.READ,
    );

    const where: Prisma.OvertimeRecordWhereInput = {};
    if (scopedIds) {
      where.employeeId = query.employeeId
        ? scopedIds.includes(query.employeeId)
          ? query.employeeId
          : '__none__'
        : { in: scopedIds };
    } else if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.isPaid === 'true') where.isPaid = true;
    if (query.isPaid === 'false') where.isPaid = false;

    return this.prisma.overtimeRecord.findMany({
      where,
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
        paidPayrollRun: { select: { id: true, month: true, year: true, status: true } },
      },
      orderBy: { workDate: 'desc' },
      take: 100,
    });
  }

  async getSummaryReport(actor: AuthUserContext) {
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      'overtime',
      PermissionAction.READ,
    );

    const whereRec: Prisma.OvertimeRecordWhereInput = scopedIds
      ? { employeeId: { in: scopedIds } }
      : {};
    const whereReq: Prisma.OvertimeRequestWhereInput = scopedIds
      ? { employeeId: { in: scopedIds } }
      : {};

    const [records, pendingManagerCount, pendingHrCount] = await Promise.all([
      this.prisma.overtimeRecord.findMany({ where: whereRec }),
      this.prisma.overtimeRequest.count({
        where: { ...whereReq, status: OvertimeStatus.PENDING_MANAGER },
      }),
      this.prisma.overtimeRequest.count({
        where: { ...whereReq, status: OvertimeStatus.PENDING_HR },
      }),
    ]);

    let totalApprovedHours = new Decimal(0);
    let unpaidEffectiveHours = new Decimal(0);
    let paidEffectiveHours = new Decimal(0);
    const byCategory: Record<string, number> = {};

    for (const r of records) {
      const hrs = new Decimal(r.approvedHours.toString());
      const eff = new Decimal(r.effectivePayHours.toString());
      totalApprovedHours = totalApprovedHours.plus(hrs);
      if (r.isPaid) paidEffectiveHours = paidEffectiveHours.plus(eff);
      else unpaidEffectiveHours = unpaidEffectiveHours.plus(eff);
      byCategory[r.category] = Number(
        new Decimal(byCategory[r.category] ?? 0).plus(hrs).toFixed(2),
      );
    }

    return {
      totalRecords: records.length,
      totalApprovedHours: totalApprovedHours.toFixed(2),
      unpaidEffectiveHours: unpaidEffectiveHours.toFixed(2),
      paidEffectiveHours: paidEffectiveHours.toFixed(2),
      pendingManagerCount,
      pendingHrCount,
      byCategory,
    };
  }
}
