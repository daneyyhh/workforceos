import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
import { PermissionAction, PermissionScope, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, CurrentUser, HierarchyScopeService, RequirePermissions, hasPermission } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateShiftDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ example: '09:30' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime: string;

  @ApiProperty({ example: '18:30' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isOvernight = false;

  @ApiPropertyOptional({ default: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  breakDurationMinutes = 60;

  @ApiPropertyOptional({ default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  graceMinutesLate = 15;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  graceMinutesEarly = 10;

  @ApiPropertyOptional({ default: 480 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  minFullDayMinutes = 480;

  @ApiPropertyOptional({ default: 240 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  minHalfDayMinutes = 240;

  @ApiPropertyOptional({ type: [Number], default: [0, 6] })
  @IsOptional()
  @IsArray()
  weeklyOffDays: number[] = [0, 6];
}

export class UpdateShiftDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isOvernight?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  breakDurationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  graceMinutesLate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  graceMinutesEarly?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  weeklyOffDays?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignShiftDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsUUID('4')
  shiftId: string;

  @ApiProperty()
  @IsDateString()
  effectiveFrom: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rotationGroup?: string;
}

export class RotateScheduleDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  employeeIds: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  shiftSequenceIds: string[];

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  weeksCount: number;
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  findAll() {
    return this.prisma.shift.findMany({
      include: {
        _count: { select: { assignments: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateShiftDto, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.CREATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can create global shift templates');
    }
    const shift = await this.prisma.shift.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        startTime: dto.startTime,
        endTime: dto.endTime,
        isOvernight: dto.isOvernight ?? false,
        breakDurationMinutes: dto.breakDurationMinutes ?? 60,
        graceMinutesLate: dto.graceMinutesLate ?? 15,
        graceMinutesEarly: dto.graceMinutesEarly ?? 10,
        minFullDayMinutes: dto.minFullDayMinutes ?? 480,
        minHalfDayMinutes: dto.minHalfDayMinutes ?? 240,
        weeklyOffDays: (dto.weeklyOffDays ?? [0, 6]) as Prisma.InputJsonValue,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_CREATED',
      entityType: 'Shift',
      entityId: shift.id,
      afterData: shift,
    });
    return shift;
  }

  async update(id: string, dto: UpdateShiftDto, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.UPDATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can modify global shift templates');
    }
    const existing = await this.prisma.shift.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Shift not found');
    const updated = await this.prisma.shift.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.isOvernight !== undefined ? { isOvernight: dto.isOvernight } : {}),
        ...(dto.breakDurationMinutes !== undefined ? { breakDurationMinutes: dto.breakDurationMinutes } : {}),
        ...(dto.graceMinutesLate !== undefined ? { graceMinutesLate: dto.graceMinutesLate } : {}),
        ...(dto.graceMinutesEarly !== undefined ? { graceMinutesEarly: dto.graceMinutesEarly } : {}),
        ...(dto.weeklyOffDays !== undefined ? { weeklyOffDays: dto.weeklyOffDays as Prisma.InputJsonValue } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_UPDATED',
      entityType: 'Shift',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async remove(id: string, actor: AuthUserContext) {
    if (hasPermission(actor, 'shifts', PermissionAction.DELETE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can delete shift templates');
    }
    const existing = await this.prisma.shift.findUnique({
      where: { id },
      include: { _count: { select: { assignments: true, attendanceRecords: true } } },
    });
    if (!existing) throw new NotFoundException('Shift not found');
    if (existing._count.assignments > 0 || existing._count.attendanceRecords > 0) {
      throw new BadRequestException('Cannot delete shift with existing employee assignments or attendance records');
    }
    await this.prisma.shift.delete({ where: { id } });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_DELETED',
      entityType: 'Shift',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }

  async assignEmployee(dto: AssignShiftDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'shifts',
      PermissionAction.UPDATE,
    );
    if (visibleIds !== null && !visibleIds.includes(dto.employeeId)) {
      throw new ForbiddenException('Not authorized to assign shifts outside your reporting hierarchy');
    }
    const start = new Date(dto.effectiveFrom);
    const end = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (end && end < start) {
      throw new BadRequestException('effectiveTo cannot be earlier than effectiveFrom');
    }

    // Check overlapping bounded/active shift assignments
    const overlapping = await this.prisma.employeeShiftAssignment.findMany({
      where: {
        employeeId: dto.employeeId,
        OR: [
          { effectiveTo: null, effectiveFrom: { lte: end ?? new Date('9999-12-31') } },
          ...(end
            ? [{ effectiveFrom: { lte: end }, effectiveTo: { gte: start } }]
            : [{ effectiveTo: { gte: start } }]),
        ],
      },
    });

    // Automatically close open-ended prior assignment if starting later, else reject explicit overlap
    const exactOverlap = overlapping.find(
      (a) => a.effectiveFrom.getTime() === start.getTime() || (a.effectiveTo !== null && a.effectiveTo >= start),
    );
    if (exactOverlap) {
      throw new BadRequestException('Shift assignment overlaps an existing shift period for this employee');
    }

    const assignment = await this.prisma.$transaction(async (tx) => {
      for (const openPrev of overlapping) {
        if (!openPrev.effectiveTo && openPrev.effectiveFrom < start) {
          const dayBefore = new Date(start);
          dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
          await tx.employeeShiftAssignment.update({
            where: { id: openPrev.id },
            data: { effectiveTo: dayBefore },
          });
        }
      }

      return tx.employeeShiftAssignment.create({
        data: {
          employeeId: dto.employeeId,
          shiftId: dto.shiftId,
          effectiveFrom: start,
          effectiveTo: end,
          rotationGroup: dto.rotationGroup,
        },
        include: {
          shift: true,
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SHIFT_ASSIGNED',
      entityType: 'EmployeeShiftAssignment',
      entityId: assignment.id,
      afterData: assignment,
    });

    return assignment;
  }

  async generateRotatingSchedule(dto: RotateScheduleDto, actor: AuthUserContext) {
    if (dto.shiftSequenceIds.length === 0 || dto.employeeIds.length === 0) {
      throw new BadRequestException('Employees and shift sequence are required');
    }
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'shifts',
      PermissionAction.UPDATE,
    );
    if (visibleIds !== null && dto.employeeIds.some((id) => !visibleIds.includes(id))) {
      throw new ForbiddenException('Not authorized to schedule employees outside your reporting hierarchy');
    }

    const createdAssignments: unknown[] = [];
    const baseStart = new Date(dto.startDate);

    for (let empIdx = 0; empIdx < dto.employeeIds.length; empIdx++) {
      const empId = dto.employeeIds[empIdx];
      for (let w = 0; w < dto.weeksCount; w++) {
        const shiftId = dto.shiftSequenceIds[(w + empIdx) % dto.shiftSequenceIds.length];
        const weekStart = new Date(baseStart);
        weekStart.setUTCDate(weekStart.getUTCDate() + w * 7);
        const weekEnd = new Date(weekStart);
        weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);

        const assigned = await this.assignEmployee(
          {
            employeeId: empId,
            shiftId,
            effectiveFrom: weekStart.toISOString().slice(0, 10),
            effectiveTo: weekEnd.toISOString().slice(0, 10),
            rotationGroup: `ROT-W${w + 1}`,
          },
          actor,
        );
        createdAssignments.push(assigned);
      }
    }

    return { createdCount: createdAssignments.length, assignments: createdAssignments };
  }

  async getSchedule(actor: AuthUserContext, employeeId?: string) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'shifts',
      PermissionAction.READ,
    );
    const where: Prisma.EmployeeShiftAssignmentWhereInput = {
      ...(employeeId ? { employeeId } : {}),
      ...(visibleIds !== null
        ? { employeeId: employeeId && visibleIds.includes(employeeId) ? employeeId : { in: visibleIds } }
        : {}),
    };
    return this.prisma.employeeShiftAssignment.findMany({
      where,
      include: {
        shift: true,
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
      orderBy: [{ effectiveFrom: 'desc' }],
    });
  }
}

@ApiTags('Shifts')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get()
  @RequirePermissions({ module: 'shifts', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List shift definitions' })
  findAll() {
    return this.service.findAll();
  }

  @Get('schedule')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get shift assignments and history' })
  getSchedule(@CurrentUser() actor: AuthUserContext, @Query('employeeId') employeeId?: string) {
    return this.service.getSchedule(actor, employeeId);
  }

  @Post()
  @RequirePermissions({ module: 'shifts', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create shift' })
  create(@Body() dto: CreateShiftDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update shift' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShiftDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Delete unused shift' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.remove(id, actor);
  }

  @Post('assign')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Assign shift to employee with overlap validation' })
  assign(@Body() dto: AssignShiftDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.assignEmployee(dto, actor);
  }

  @Post('rotate')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Generate rotating shift schedule across employees' })
  rotate(@Body() dto: RotateScheduleDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.generateRotatingSchedule(dto, actor);
  }
}

@Module({
  controllers: [ShiftsController],
  providers: [ShiftsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
