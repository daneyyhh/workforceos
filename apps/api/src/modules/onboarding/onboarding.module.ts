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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { EmploymentStatus, LifecycleStatus, PermissionAction, PermissionScope, Prisma, TaskStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class StartOnboardingDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  probationEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  assignedBuddyEmpId?: string;
}

export class UpdateTaskStatusDto {
  @ApiProperty({ enum: TaskStatus })
  @IsEnum(TaskStatus)
  status: TaskStatus;
}

export class AddOnboardingTaskDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'onboarding',
      PermissionAction.READ,
    );
    const where: Prisma.OnboardingProcessWhereInput =
      visibleIds !== null ? { employeeId: { in: visibleIds } } : {};

    return this.prisma.onboardingProcess.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            workEmail: true,
            employmentStatus: true,
            department: { select: { name: true } },
            designation: { select: { title: true } },
          },
        },
        tasks: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async start(dto: StartOnboardingDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'onboarding', PermissionAction.CREATE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can initiate employee onboarding');
    }
    const existing = await this.prisma.onboardingProcess.findUnique({
      where: { employeeId: dto.employeeId },
    });
    if (existing) {
      throw new BadRequestException('Onboarding process already exists for this employee');
    }

    const startDate = new Date(dto.startDate);
    const probationEnd = dto.probationEndDate
      ? new Date(dto.probationEndDate)
      : new Date(startDate.getTime() + 90 * 24 * 60 * 60 * 1000);

    const created = await this.prisma.onboardingProcess.create({
      data: {
        employeeId: dto.employeeId,
        startDate,
        probationEndDate: probationEnd,
        assignedBuddyEmpId: dto.assignedBuddyEmpId ?? null,
        tasks: {
          create: [
            { title: 'Collect Identity, PAN & Educational Certificates', category: 'DOCUMENTS', sortOrder: 1 },
            { title: 'Sign Offer & Appointment Letter', category: 'CONTRACT', sortOrder: 2 },
            { title: 'Complete Bank & Statutory Details', category: 'PAYROLL', sortOrder: 3 },
            { title: 'Assign Workstation & Access Card', category: 'ASSETS', sortOrder: 4 },
            { title: 'Acknowledge Company Policies (PoSH & InfoSec)', category: 'POLICY', sortOrder: 5 },
            { title: '90-Day Probation Confirmation Review', category: 'PROBATION', dueDate: probationEnd, sortOrder: 6 },
          ],
        },
      },
      include: { tasks: true, employee: true },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ONBOARDING_STARTED',
      entityType: 'OnboardingProcess',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async addTask(processId: string, dto: AddOnboardingTaskDto, actor: AuthUserContext) {
    const proc = await this.prisma.onboardingProcess.findUnique({
      where: { id: processId },
      include: { tasks: true },
    });
    if (!proc) throw new NotFoundException('Onboarding process not found');
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'onboarding',
      PermissionAction.UPDATE,
    );
    if (visibleIds !== null && !visibleIds.includes(proc.employeeId)) {
      throw new ForbiddenException('Not authorized to add onboarding tasks outside your scope');
    }
    return this.prisma.onboardingTask.create({
      data: {
        onboardingProcessId: processId,
        title: dto.title.trim(),
        category: dto.category.trim().toUpperCase(),
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        sortOrder: proc.tasks.length + 1,
      },
    });
  }

  async updateTaskStatus(taskId: string, dto: UpdateTaskStatusDto, actor: AuthUserContext) {
    const task = await this.prisma.onboardingTask.findUnique({
      where: { id: taskId },
      include: { onboardingProcess: { select: { employeeId: true } } },
    });
    if (!task) throw new NotFoundException('Onboarding task not found');
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'onboarding',
      PermissionAction.READ,
    );
    if (visibleIds !== null && !visibleIds.includes(task.onboardingProcess.employeeId)) {
      throw new ForbiddenException('Not authorized to update tasks outside your scope');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const t = await tx.onboardingTask.update({
        where: { id: taskId },
        data: {
          status: dto.status,
          completedAt: dto.status === TaskStatus.COMPLETED ? new Date() : null,
          completedByUserId: dto.status === TaskStatus.COMPLETED ? actor.userId : null,
        },
      });

      const siblings = await tx.onboardingTask.findMany({
        where: { onboardingProcessId: task.onboardingProcessId },
      });
      const allDone = siblings.every(
        (s) => s.status === TaskStatus.COMPLETED || s.status === TaskStatus.SKIPPED,
      );
      await tx.onboardingProcess.update({
        where: { id: task.onboardingProcessId },
        data: {
          status: allDone ? LifecycleStatus.COMPLETED : LifecycleStatus.IN_PROGRESS,
          completedAt: allDone ? new Date() : null,
        },
      });
      return t;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ONBOARDING_TASK_UPDATED',
      entityType: 'OnboardingTask',
      entityId: taskId,
      afterData: { status: updated.status },
    });
    return updated;
  }

  async confirmProbation(processId: string, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'onboarding', PermissionAction.APPROVE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can confirm employee probation');
    }
    const proc = await this.prisma.onboardingProcess.findUnique({
      where: { id: processId },
      include: { employee: true },
    });
    if (!proc) throw new NotFoundException('Onboarding process not found');

    const today = new Date();
    const res = await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: proc.employeeId },
        data: {
          employmentStatus: EmploymentStatus.ACTIVE,
          confirmationDate: today,
        },
      });
      await tx.employmentHistory.create({
        data: {
          employeeId: proc.employeeId,
          effectiveDate: today,
          changeType: 'PROBATION_CONFIRMED',
          status: EmploymentStatus.ACTIVE,
          remarks: 'Probation confirmed',
          changedById: actor.userId,
        },
      });
      return tx.onboardingProcess.update({
        where: { id: processId },
        data: { status: LifecycleStatus.COMPLETED, completedAt: today },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PROBATION_CONFIRMED',
      entityType: 'Employee',
      entityId: proc.employeeId,
      afterData: { confirmationDate: today.toISOString() },
    });
    return res;
  }
}

@ApiTags('Onboarding')
@ApiBearerAuth()
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly service: OnboardingService) {}

  @Get()
  @RequirePermissions({ module: 'onboarding', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List employee onboarding checklists' })
  findAll(@CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(actor);
  }

  @Post()
  @RequirePermissions({ module: 'onboarding', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Start onboarding workflow for an employee' })
  start(@Body() dto: StartOnboardingDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.start(dto, actor);
  }

  @Post(':id/tasks')
  @RequirePermissions({ module: 'onboarding', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Add onboarding task item' })
  addTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddOnboardingTaskDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.addTask(id, dto, actor);
  }

  @Patch('tasks/:taskId')
  @RequirePermissions({ module: 'onboarding', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update onboarding task completion status' })
  updateTask(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskStatusDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateTaskStatus(taskId, dto, actor);
  }

  @Post(':id/confirm-probation')
  @RequirePermissions({ module: 'onboarding', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Confirm employee probation and mark status ACTIVE' })
  confirmProbation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.confirmProbation(id, actor);
  }
}

@Module({
  controllers: [OnboardingController],
  providers: [OnboardingService],
  exports: [OnboardingService],
})
export class OnboardingModule {}
