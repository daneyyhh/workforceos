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
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  AccrualFrequency,
  Gender,
  HalfDaySession,
  LeaveRequestStatus,
  LeaveTransactionType,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import Decimal from 'decimal.js';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export class ApplyLeaveDto {
  @ApiProperty()
  @IsUUID('4')
  leaveTypeId: string;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiProperty()
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isHalfDay = false;

  @ApiPropertyOptional({ enum: HalfDaySession })
  @IsOptional()
  @IsEnum(HalfDaySession)
  halfDaySession?: HalfDaySession;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class LeaveDecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comments?: string;
}

export class LeaveQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LeaveRequestStatus })
  @IsOptional()
  @IsEnum(LeaveRequestStatus)
  status?: LeaveRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;
}

export class CreateLeavePolicyDto {
  @ApiProperty()
  @IsUUID('4')
  leaveTypeId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumberString()
  annualEntitlement: string;

  @ApiProperty({ enum: AccrualFrequency })
  @IsEnum(AccrualFrequency)
  accrualFrequency: AccrualFrequency;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowCarryForward = false;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  maxCarryForward = '0';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowHalfDay = true;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiresHrApproval = false;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minNoticeDays = 0;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  applicableGender?: Gender;

  @ApiProperty()
  @IsDateString()
  effectiveFrom: string;
}

export class UpdateLeavePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  annualEntitlement?: string;

  @ApiPropertyOptional({ enum: AccrualFrequency })
  @IsOptional()
  @IsEnum(AccrualFrequency)
  accrualFrequency?: AccrualFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowCarryForward?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  maxCarryForward?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresHrApproval?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  listLeaveTypes() {
    return this.prisma.leaveType.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }

  listPolicies() {
    return this.prisma.leavePolicy.findMany({
      include: { leaveType: true },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async createPolicy(dto: CreateLeavePolicyDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'leave', PermissionAction.CREATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can create leave policies');
    }
    const policy = await this.prisma.leavePolicy.create({
      data: {
        leaveTypeId: dto.leaveTypeId,
        name: dto.name.trim(),
        annualEntitlement: new Prisma.Decimal(dto.annualEntitlement),
        accrualFrequency: dto.accrualFrequency,
        allowCarryForward: dto.allowCarryForward ?? false,
        maxCarryForward: new Prisma.Decimal(dto.maxCarryForward ?? '0'),
        allowHalfDay: dto.allowHalfDay ?? true,
        requiresHrApproval: dto.requiresHrApproval ?? false,
        minNoticeDays: dto.minNoticeDays ?? 0,
        applicableGender: dto.applicableGender ?? null,
        effectiveFrom: new Date(dto.effectiveFrom),
      },
      include: { leaveType: true },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_POLICY_CREATED',
      entityType: 'LeavePolicy',
      entityId: policy.id,
      afterData: policy,
    });
    return policy;
  }

  async updatePolicy(id: string, dto: UpdateLeavePolicyDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'leave', PermissionAction.UPDATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can update leave policies');
    }
    const existing = await this.prisma.leavePolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Leave policy not found');
    const updated = await this.prisma.leavePolicy.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.annualEntitlement !== undefined
          ? { annualEntitlement: new Prisma.Decimal(dto.annualEntitlement) }
          : {}),
        ...(dto.accrualFrequency !== undefined ? { accrualFrequency: dto.accrualFrequency } : {}),
        ...(dto.allowCarryForward !== undefined ? { allowCarryForward: dto.allowCarryForward } : {}),
        ...(dto.maxCarryForward !== undefined
          ? { maxCarryForward: new Prisma.Decimal(dto.maxCarryForward) }
          : {}),
        ...(dto.requiresHrApproval !== undefined ? { requiresHrApproval: dto.requiresHrApproval } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: { leaveType: true },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_POLICY_UPDATED',
      entityType: 'LeavePolicy',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  private async calculateWorkingLeaveDays(
    employeeId: string,
    startDate: Date,
    endDate: Date,
    isHalfDay: boolean,
  ): Promise<Decimal> {
    if (endDate < startDate) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }
    if (isHalfDay) {
      if (startDate.toISOString().slice(0, 10) !== endDate.toISOString().slice(0, 10)) {
        throw new BadRequestException('Half-day leave must start and end on the same date');
      }
      return new Decimal('0.50');
    }

    const [holidays, shiftAssign, company] = await Promise.all([
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: startDate, lte: endDate } },
      }),
      this.prisma.employeeShiftAssignment.findFirst({
        where: { employeeId, effectiveFrom: { lte: startDate } },
        include: { shift: true },
        orderBy: { effectiveFrom: 'desc' },
      }),
      this.prisma.companySetting.findFirst({ select: { workingDays: true } }),
    ]);

    const holidaySet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));
    const weeklyOffs = Array.isArray(shiftAssign?.shift?.weeklyOffDays)
      ? (shiftAssign.shift.weeklyOffDays as number[])
      : Array.isArray(company?.workingDays)
        ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !(company!.workingDays as number[]).includes(d))
        : [0, 6];

    let count = 0;
    const cursor = new Date(startDate);
    while (cursor <= endDate) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!weeklyOffs.includes(cursor.getUTCDay()) && !holidaySet.has(iso)) {
        count++;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (count <= 0) {
      throw new BadRequestException('Selected dates consist exclusively of holidays or weekly offs');
    }

    return new Decimal(count);
  }

  async applyLeave(dto: ApplyLeaveDto, actor: AuthUserContext) {
    if (!actor.employeeId) throw new BadRequestException('No linked employee profile');
    const employeeId = actor.employeeId;

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    const year = startDate.getUTCFullYear();

    const [leaveType, policy, employee] = await Promise.all([
      this.prisma.leaveType.findUnique({ where: { id: dto.leaveTypeId } }),
      this.prisma.leavePolicy.findFirst({ where: { leaveTypeId: dto.leaveTypeId, isActive: true } }),
      this.prisma.employee.findUnique({ where: { id: employeeId } }),
    ]);
    if (!leaveType || !leaveType.isActive) throw new NotFoundException('Leave type not found');
    if (!employee) throw new NotFoundException('Employee not found');

    if (policy?.applicableGender && employee.gender && policy.applicableGender !== employee.gender) {
      throw new BadRequestException(`${leaveType.name} is not applicable for this employee`);
    }
    if (dto.isHalfDay && policy && !policy.allowHalfDay) {
      throw new BadRequestException(`Half-day requests are disabled for ${leaveType.name}`);
    }

    // Prevent overlapping leave requests
    const overlap = await this.prisma.leaveRequest.findFirst({
      where: {
        employeeId,
        status: { in: [LeaveRequestStatus.PENDING_MANAGER, LeaveRequestStatus.PENDING_HR, LeaveRequestStatus.APPROVED] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    });
    if (overlap) {
      throw new BadRequestException('Leave request overlaps an existing active or pending leave request');
    }

    const totalDays = await this.calculateWorkingLeaveDays(
      employeeId,
      startDate,
      endDate,
      dto.isHalfDay ?? false,
    );

    const request = await this.prisma.$transaction(async (tx) => {
      if (leaveType.isPaid) {
        let balance = await tx.leaveBalance.findUnique({
          where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: leaveType.id, year } },
        });
        if (!balance) {
          const initialAlloc = policy ? policy.annualEntitlement : new Prisma.Decimal(0);
          balance = await tx.leaveBalance.create({
            data: {
              employeeId,
              leaveTypeId: leaveType.id,
              year,
              allocatedDays: initialAlloc,
              accruedDays: initialAlloc,
              availableDays: initialAlloc,
            },
          });
        }

        const avail = new Decimal(balance.availableDays.toString());
        if (avail.lessThan(totalDays)) {
          throw new BadRequestException(
            `Insufficient ${leaveType.name} balance. Available: ${avail.toFixed(2)}, Requested: ${totalDays.toFixed(2)}`,
          );
        }

        const nextPending = new Decimal(balance.pendingDays.toString()).plus(totalDays);
        const nextAvail = avail.minus(totalDays);

        await tx.leaveBalance.update({
          where: { id: balance.id },
          data: {
            pendingDays: new Prisma.Decimal(nextPending.toFixed(2)),
            availableDays: new Prisma.Decimal(nextAvail.toFixed(2)),
          },
        });
      }

      const initialStatus = employee.reportingManagerId
        ? LeaveRequestStatus.PENDING_MANAGER
        : LeaveRequestStatus.PENDING_HR;

      return tx.leaveRequest.create({
        data: {
          employeeId,
          leaveTypeId: leaveType.id,
          startDate,
          endDate,
          totalDays: new Prisma.Decimal(totalDays.toFixed(2)),
          isHalfDay: dto.isHalfDay ?? false,
          halfDaySession: dto.isHalfDay ? dto.halfDaySession ?? HalfDaySession.FIRST_HALF : null,
          reason: dto.reason.trim(),
          status: initialStatus,
        },
        include: { leaveType: true },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_APPLIED',
      entityType: 'LeaveRequest',
      entityId: request.id,
      afterData: request,
    });

    const empRec = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { firstName: true, lastName: true, reportingManager: { select: { userId: true } } },
    });
    const empName = empRec ? `${empRec.firstName} ${empRec.lastName}` : actor.email;
    const rangeStr = `${startDate.toISOString().slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}`;
    if (request.status === LeaveRequestStatus.PENDING_MANAGER && empRec?.reportingManager?.userId) {
      await this.notifications.notify({
        userId: empRec.reportingManager.userId,
        category: 'LEAVE',
        title: `Leave request awaiting approval: ${empName}`,
        message: `${empName} requested ${request.totalDays.toString()} day(s) of ${request.leaveType.name} (${rangeStr}).`,
        actionUrl: '/leave',
        dedupeKey: `leave-applied:${request.id}`,
      });
    } else {
      await this.notifications.notifyRoleUsers(['HR_ADMIN'], {
        category: 'LEAVE',
        title: `Leave request awaiting HR review: ${empName}`,
        message: `${empName} requested ${request.totalDays.toString()} day(s) of ${request.leaveType.name} (${rangeStr}).`,
        actionUrl: '/leave',
        dedupeKey: `leave-applied-hr:${request.id}`,
      });
    }

    return request;
  }

  async approve(id: string, dto: LeaveDecisionDto, actor: AuthUserContext) {
    const req = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { leaveType: true, employee: true },
    });
    if (!req) throw new NotFoundException('Leave request not found');
    if (
      req.status !== LeaveRequestStatus.PENDING_MANAGER &&
      req.status !== LeaveRequestStatus.PENDING_HR
    ) {
      throw new BadRequestException(`Cannot approve request in status ${req.status}`);
    }
    if (req.employeeId === actor.employeeId && !isHrAdmin(actor)) {
      throw new ForbiddenException('You cannot approve your own leave request');
    }

    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'leave',
      PermissionAction.APPROVE,
    );
    if (visibleIds !== null && !visibleIds.includes(req.employeeId)) {
      throw new ForbiddenException('Not authorized to approve leave for this employee');
    }

    const policy = await this.prisma.leavePolicy.findFirst({
      where: { leaveTypeId: req.leaveTypeId, isActive: true },
    });
    const isHrActor = isHrAdmin(actor);

    if (req.status === LeaveRequestStatus.PENDING_HR && !isHrActor) {
      throw new ForbiddenException('HR authorization is required for final approval');
    }

    const moveToHrStage =
      req.status === LeaveRequestStatus.PENDING_MANAGER && policy?.requiresHrApproval && !isHrActor;
    const nextStatus = moveToHrStage ? LeaveRequestStatus.PENDING_HR : LeaveRequestStatus.APPROVED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedReq = await tx.leaveRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(nextStatus === LeaveRequestStatus.APPROVED ? { balanceDeducted: true } : {}),
        },
        include: { leaveType: true, approvals: true },
      });

      if (actor.employeeId) {
        await tx.leaveApproval.create({
          data: {
            leaveRequestId: id,
            approverId: actor.employeeId,
            stage: req.status === LeaveRequestStatus.PENDING_MANAGER ? 'MANAGER' : 'HR',
            decision: 'APPROVED',
            comments: dto.comments,
          },
        });
      }

      if (nextStatus === LeaveRequestStatus.APPROVED && req.leaveType.isPaid) {
        const year = req.startDate.getUTCFullYear();
        const dedupeKey = `deduct:${req.id}`;
        const existingTx = await tx.leaveTransaction.findUnique({
          where: { idempotencyKey: dedupeKey },
        });
        if (!existingTx) {
          const bal = await tx.leaveBalance.findUnique({
            where: {
              employeeId_leaveTypeId_year: {
                employeeId: req.employeeId,
                leaveTypeId: req.leaveTypeId,
                year,
              },
            },
          });
          if (bal) {
            const days = new Decimal(req.totalDays.toString());
            const nextPending = Decimal.max(0, new Decimal(bal.pendingDays.toString()).minus(days));
            const nextUsed = new Decimal(bal.usedDays.toString()).plus(days);
            await tx.leaveBalance.update({
              where: { id: bal.id },
              data: {
                pendingDays: new Prisma.Decimal(nextPending.toFixed(2)),
                usedDays: new Prisma.Decimal(nextUsed.toFixed(2)),
              },
            });
            await tx.leaveTransaction.create({
              data: {
                employeeId: req.employeeId,
                leaveTypeId: req.leaveTypeId,
                leaveRequestId: req.id,
                year,
                transactionType: LeaveTransactionType.DEDUCTION,
                daysDelta: new Prisma.Decimal(days.negated().toFixed(2)),
                balanceAfter: bal.availableDays,
                idempotencyKey: dedupeKey,
                remarks: 'Approved leave balance deduction',
                createdByUserId: actor.userId,
              },
            });
          }
        }
      }

      return updatedReq;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_APPROVED',
      entityType: 'LeaveRequest',
      entityId: id,
      beforeData: { status: req.status },
      afterData: { status: updated.status, comments: dto.comments },
    });

    if (req.employee.userId) {
      await this.notifications.notify({
        userId: req.employee.userId,
        category: 'LEAVE',
        title:
          updated.status === LeaveRequestStatus.PENDING_HR
            ? `${req.leaveType.name} approved by Manager (pending HR)`
            : `${req.leaveType.name} leave approved`,
        message: `Your leave from ${req.startDate.toISOString().slice(0, 10)} to ${req.endDate.toISOString().slice(0, 10)} (${req.totalDays.toString()} day(s)) status is now ${updated.status}.`,
        actionUrl: '/my-leave',
        dedupeKey: `leave-approved:${id}:${updated.status}`,
        email: updated.status === LeaveRequestStatus.APPROVED,
      });
    }
    if (updated.status === LeaveRequestStatus.PENDING_HR) {
      await this.notifications.notifyRoleUsers(['HR_ADMIN'], {
        category: 'LEAVE',
        title: `Final HR leave approval needed: ${req.employee.firstName} ${req.employee.lastName}`,
        message: `${req.employee.firstName} ${req.employee.lastName}'s ${req.leaveType.name} request was approved at manager stage and awaits HR approval.`,
        actionUrl: '/leave',
        dedupeKey: `leave-pending-hr:${id}`,
      });
    }

    return updated;
  }

  async reject(id: string, dto: LeaveDecisionDto, actor: AuthUserContext) {
    const req = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { leaveType: true },
    });
    if (!req) throw new NotFoundException('Leave request not found');
    if (
      req.status !== LeaveRequestStatus.PENDING_MANAGER &&
      req.status !== LeaveRequestStatus.PENDING_HR
    ) {
      throw new BadRequestException(`Cannot reject request in status ${req.status}`);
    }

    if (req.employeeId === actor.employeeId && !isHrAdmin(actor)) {
      throw new ForbiddenException('You cannot reject your own leave request');
    }
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'leave',
      PermissionAction.REJECT,
    );
    if (visibleIds !== null && !visibleIds.includes(req.employeeId)) {
      throw new ForbiddenException('Not authorized to reject leave for this employee');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.leaveRequest.update({
        where: { id },
        data: { status: LeaveRequestStatus.REJECTED },
      });

      if (actor.employeeId) {
        await tx.leaveApproval.create({
          data: {
            leaveRequestId: id,
            approverId: actor.employeeId,
            stage: req.status === LeaveRequestStatus.PENDING_MANAGER ? 'MANAGER' : 'HR',
            decision: 'REJECTED',
            comments: dto.comments,
          },
        });
      }

      if (req.leaveType.isPaid) {
        const year = req.startDate.getUTCFullYear();
        const bal = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId: req.employeeId,
              leaveTypeId: req.leaveTypeId,
              year,
            },
          },
        });
        if (bal) {
          const days = new Decimal(req.totalDays.toString());
          const nextPending = Decimal.max(0, new Decimal(bal.pendingDays.toString()).minus(days));
          const nextAvail = new Decimal(bal.availableDays.toString()).plus(days);
          await tx.leaveBalance.update({
            where: { id: bal.id },
            data: {
              pendingDays: new Prisma.Decimal(nextPending.toFixed(2)),
              availableDays: new Prisma.Decimal(nextAvail.toFixed(2)),
            },
          });
        }
      }

      return res;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_REJECTED',
      entityType: 'LeaveRequest',
      entityId: id,
      beforeData: { status: req.status },
      afterData: { status: updated.status, comments: dto.comments },
    });

    const emp = await this.prisma.employee.findUnique({
      where: { id: req.employeeId },
      select: { userId: true },
    });
    if (emp?.userId) {
      await this.notifications.notify({
        userId: emp.userId,
        category: 'LEAVE',
        title: `${req.leaveType.name} leave rejected`,
        message: `Your leave request (${req.startDate.toISOString().slice(0, 10)} to ${req.endDate.toISOString().slice(0, 10)}) was rejected.${dto.comments ? ` Reason: ${dto.comments}` : ''}`,
        actionUrl: '/my-leave',
        dedupeKey: `leave-rejected:${id}`,
        email: true,
      });
    }

    return updated;
  }

  async cancel(id: string, dto: LeaveDecisionDto, actor: AuthUserContext) {
    const req = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { leaveType: true },
    });
    if (!req) throw new NotFoundException('Leave request not found');
    if (req.status === LeaveRequestStatus.CANCELLED || req.status === LeaveRequestStatus.REJECTED) {
      throw new BadRequestException('Leave request is already cancelled or rejected');
    }

    const isHrOrAdmin = isHrAdmin(actor);
    if (req.employeeId !== actor.employeeId && !isHrOrAdmin) {
      throw new ForbiddenException('Not authorized to cancel this leave request');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.leaveRequest.update({
        where: { id },
        data: {
          status: LeaveRequestStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationNote: dto.comments,
          balanceDeducted: false,
        },
      });

      if (req.leaveType.isPaid) {
        const year = req.startDate.getUTCFullYear();
        const bal = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId: req.employeeId,
              leaveTypeId: req.leaveTypeId,
              year,
            },
          },
        });

        if (bal) {
          const days = new Decimal(req.totalDays.toString());
          if (req.status === LeaveRequestStatus.APPROVED && req.balanceDeducted) {
            const revKey = `reverse:${req.id}`;
            const alreadyReversed = await tx.leaveTransaction.findUnique({
              where: { idempotencyKey: revKey },
            });
            if (!alreadyReversed) {
              const nextUsed = Decimal.max(0, new Decimal(bal.usedDays.toString()).minus(days));
              const nextAvail = new Decimal(bal.availableDays.toString()).plus(days);
              await tx.leaveBalance.update({
                where: { id: bal.id },
                data: {
                  usedDays: new Prisma.Decimal(nextUsed.toFixed(2)),
                  availableDays: new Prisma.Decimal(nextAvail.toFixed(2)),
                },
              });
              await tx.leaveTransaction.create({
                data: {
                  employeeId: req.employeeId,
                  leaveTypeId: req.leaveTypeId,
                  leaveRequestId: req.id,
                  year,
                  transactionType: LeaveTransactionType.REVERSAL,
                  daysDelta: new Prisma.Decimal(days.toFixed(2)),
                  balanceAfter: new Prisma.Decimal(nextAvail.toFixed(2)),
                  idempotencyKey: revKey,
                  remarks: 'Leave cancellation refund',
                  createdByUserId: actor.userId,
                },
              });
            }
          } else if (
            req.status === LeaveRequestStatus.PENDING_MANAGER ||
            req.status === LeaveRequestStatus.PENDING_HR
          ) {
            const nextPending = Decimal.max(0, new Decimal(bal.pendingDays.toString()).minus(days));
            const nextAvail = new Decimal(bal.availableDays.toString()).plus(days);
            await tx.leaveBalance.update({
              where: { id: bal.id },
              data: {
                pendingDays: new Prisma.Decimal(nextPending.toFixed(2)),
                availableDays: new Prisma.Decimal(nextAvail.toFixed(2)),
              },
            });
          }
        }
      }

      return res;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEAVE_CANCELLED',
      entityType: 'LeaveRequest',
      entityId: id,
      beforeData: { status: req.status },
      afterData: { status: updated.status, comments: dto.comments },
    });

    return updated;
  }

  async listRequests(query: LeaveQueryDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'leave',
      PermissionAction.READ,
    );
    const where: Prisma.LeaveRequestWhereInput = {
      ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
      ...(query.employeeId
        ? visibleIds === null || visibleIds.includes(query.employeeId)
          ? { employeeId: query.employeeId }
          : { employeeId: { in: [] } }
        : {}),
      ...(query.status ? { status: query.status } : {}),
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
      this.prisma.leaveRequest.findMany({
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
          leaveType: true,
          approvals: {
            include: {
              approver: { select: { id: true, firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.leaveRequest.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async listBalances(year: number, employeeId: string | undefined, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'leave',
      PermissionAction.READ,
    );
    const targetFilter = employeeId
      ? visibleIds === null || visibleIds.includes(employeeId)
        ? employeeId
        : undefined
      : undefined;

    if (employeeId && !targetFilter) {
      throw new ForbiddenException('Not authorized to view leave balances for this employee');
    }

    return this.prisma.leaveBalance.findMany({
      where: {
        year,
        ...(targetFilter
          ? { employeeId: targetFilter }
          : visibleIds !== null
            ? { employeeId: { in: visibleIds } }
            : {}),
      },
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        leaveType: true,
      },
      orderBy: [{ employeeId: 'asc' }],
    });
  }

  async getCalendar(fromDate: string, toDate: string, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'leave',
      PermissionAction.READ,
    );
    const [approvedLeaves, holidays] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where: {
          status: LeaveRequestStatus.APPROVED,
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
          startDate: { lte: new Date(toDate) },
          endDate: { gte: new Date(fromDate) },
        },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          leaveType: true,
        },
      }),
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: new Date(fromDate), lte: new Date(toDate) } },
      }),
    ]);

    return { approvedLeaves, holidays };
  }

  async runMonthlyAccrual(year: number, month: number, actor: AuthUserContext) {
    const scope = hasPermission(actor, 'leave', PermissionAction.PROCESS);
    if (!scope || (scope !== PermissionScope.ALL && !isHrAdmin(actor))) {
      throw new ForbiddenException('Only HR Admin can process company leave accrual');
    }

    const [policies, employees] = await Promise.all([
      this.prisma.leavePolicy.findMany({
        where: { isActive: true, accrualFrequency: AccrualFrequency.MONTHLY },
      }),
      this.prisma.employee.findMany({
        where: { deletedAt: null, employmentStatus: { in: ['ACTIVE', 'PROBATION'] } },
      }),
    ]);

    let creditedCount = 0;
    for (const emp of employees) {
      for (const pol of policies) {
        if (pol.applicableGender && emp.gender && pol.applicableGender !== emp.gender) continue;
        const monthlyCredit = new Decimal(pol.annualEntitlement.toString())
          .div(12)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        const dedupeKey = `accrual:${emp.id}:${pol.leaveTypeId}:${year}-${month}`;

        await this.prisma.$transaction(async (tx) => {
          const exists = await tx.leaveTransaction.findUnique({ where: { idempotencyKey: dedupeKey } });
          if (exists) return;

          const bal = await tx.leaveBalance.upsert({
            where: {
              employeeId_leaveTypeId_year: {
                employeeId: emp.id,
                leaveTypeId: pol.leaveTypeId,
                year,
              },
            },
            update: {
              accruedDays: { increment: new Prisma.Decimal(monthlyCredit.toFixed(2)) },
              availableDays: { increment: new Prisma.Decimal(monthlyCredit.toFixed(2)) },
            },
            create: {
              employeeId: emp.id,
              leaveTypeId: pol.leaveTypeId,
              year,
              allocatedDays: new Prisma.Decimal(0),
              accruedDays: new Prisma.Decimal(monthlyCredit.toFixed(2)),
              availableDays: new Prisma.Decimal(monthlyCredit.toFixed(2)),
            },
          });

          await tx.leaveTransaction.create({
            data: {
              employeeId: emp.id,
              leaveTypeId: pol.leaveTypeId,
              year,
              transactionType: LeaveTransactionType.ACCRUAL,
              daysDelta: new Prisma.Decimal(monthlyCredit.toFixed(2)),
              balanceAfter: bal.availableDays,
              idempotencyKey: dedupeKey,
              remarks: `Monthly accrual for ${year}-${String(month).padStart(2, '0')}`,
              createdByUserId: actor.userId,
            },
          });
          creditedCount++;
        });
      }
    }

    return { year, month, creditedCount };
  }
}

@ApiTags('Leave Management')
@ApiBearerAuth()
@Controller('leave')
export class LeaveController {
  constructor(private readonly service: LeaveService) {}

  @Get('types')
  @RequirePermissions({ module: 'leave', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List leave categories' })
  listTypes() {
    return this.service.listLeaveTypes();
  }

  @Get('policies')
  @RequirePermissions({ module: 'leave', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List leave policies' })
  listPolicies() {
    return this.service.listPolicies();
  }

  @Post('policies')
  @RequirePermissions({ module: 'leave', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create leave policy' })
  createPolicy(@Body() dto: CreateLeavePolicyDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createPolicy(dto, actor);
  }

  @Patch('policies/:id')
  @RequirePermissions({ module: 'leave', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update leave policy' })
  updatePolicy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeavePolicyDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updatePolicy(id, dto, actor);
  }

  @Get('balances')
  @RequirePermissions({ module: 'leave', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List leave balances' })
  listBalances(
    @Query('year') year: string | undefined,
    @Query('employeeId') employeeId: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.listBalances(year ? Number(year) : new Date().getUTCFullYear(), employeeId, actor);
  }

  @Get('calendar')
  @RequirePermissions({ module: 'leave', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get leave and holiday calendar' })
  getCalendar(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @CurrentUser() actor: AuthUserContext,
  ) {
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10);
    const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
    return this.service.getCalendar(fromDate || defaultFrom, toDate || defaultTo, actor);
  }

  @Get('requests')
  @RequirePermissions({ module: 'leave', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List leave requests' })
  listRequests(@Query() query: LeaveQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.listRequests(query, actor);
  }

  @Post('requests')
  @RequirePermissions({ module: 'leave', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Apply for leave' })
  apply(@Body() dto: ApplyLeaveDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.applyLeave(dto, actor);
  }

  @Post('requests/:id/approve')
  @RequirePermissions({ module: 'leave', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Approve leave request and deduct balance transactionally' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeaveDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.approve(id, dto, actor);
  }

  @Post('requests/:id/reject')
  @RequirePermissions({ module: 'leave', action: PermissionAction.REJECT })
  @ApiOperation({ summary: 'Reject leave request' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeaveDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.reject(id, dto, actor);
  }

  @Post('requests/:id/cancel')
  @RequirePermissions({ module: 'leave', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Cancel leave request and safely reverse balance if already deducted' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeaveDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.cancel(id, dto, actor);
  }

  @Post('accrual/run')
  @RequirePermissions({ module: 'leave', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Run idempotent monthly leave accrual' })
  runAccrual(
    @Body() body: { year: number; month: number },
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.runMonthlyAccrual(body.year, body.month, actor);
  }
}

@Module({
  controllers: [LeaveController],
  providers: [LeaveService],
  exports: [LeaveService],
})
export class LeaveModule {}
