import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  EmploymentStatus,
  LifecycleStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  TaskStatus,
  UserStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import Decimal from 'decimal.js';
import { Response } from 'express';
import PDFDocument from 'pdfkit';
import { formatINR } from '@workforceos/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isFinanceUser,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export class SubmitResignationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiProperty()
  @IsDateString()
  requestedLastDay: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class ApproveResignationDto {
  @ApiProperty()
  @IsDateString()
  approvedLastDay: string;
}

export class ExitInterviewDto {
  @ApiProperty()
  @IsString()
  notes: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;
}

@Injectable()
export class OffboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async findAll(actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'offboarding',
      PermissionAction.READ,
    );
    const where: Prisma.OffboardingProcessWhereInput =
      visibleIds !== null ? { employeeId: { in: visibleIds } } : {};

    const rows = await this.prisma.offboardingProcess.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            joiningDate: true,
            department: { select: { name: true } },
            designation: { select: { title: true } },
          },
        },
        tasks: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (isFinanceUser(actor) && !isHrAdmin(actor)) {
      return rows.map((row) => ({
        ...row,
        exitInterviewNotes: undefined,
        exitInterviewRating: undefined,
        reason: 'Payroll Settlement View',
      }));
    }
    return rows;
  }

  async submitResignation(dto: SubmitResignationDto, actor: AuthUserContext) {
    const scope = hasPermission(actor, 'offboarding', PermissionAction.CREATE);
    const employeeId =
      scope === PermissionScope.ALL && dto.employeeId ? dto.employeeId : actor.employeeId;
    if (!employeeId) throw new BadRequestException('Employee ID is required');

    const existing = await this.prisma.offboardingProcess.findUnique({ where: { employeeId } });
    if (existing) throw new BadRequestException('Offboarding process already exists for this employee');

    const requested = new Date(dto.requestedLastDay);
    const created = await this.prisma.offboardingProcess.create({
      data: {
        employeeId,
        resignationDate: new Date(),
        requestedLastDay: requested,
        reason: dto.reason.trim(),
        tasks: {
          create: [
            { title: 'Manager & HR Resignation Approval', category: 'APPROVAL', sortOrder: 1 },
            { title: 'Knowledge Transfer & Handover', category: 'HANDOVER', sortOrder: 2 },
            { title: 'Return All Allocated Company Assets', category: 'ASSETS', sortOrder: 3 },
            { title: 'Complete Exit Interview', category: 'EXIT_INTERVIEW', sortOrder: 4 },
            { title: 'Prepare Full & Final (FnF) Settlement', category: 'FINANCE', sortOrder: 5 },
            { title: 'Issue Experience & Relieving Letters', category: 'DOCUMENTS', sortOrder: 6 },
          ],
        },
      },
      include: { tasks: true, employee: true },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'RESIGNATION_SUBMITTED',
      entityType: 'OffboardingProcess',
      entityId: created.id,
      afterData: created,
    });

    if (this.notifications) {
      await this.notifications.notifyRoleUsers(['HR_ADMIN', 'FINANCE'], {
        category: 'OFFBOARDING',
        title: `Resignation submitted: ${created.employee.firstName} ${created.employee.lastName}`,
        message: `${created.employee.firstName} ${created.employee.lastName} submitted a resignation with requested last day ${dto.requestedLastDay}.`,
        actionUrl: '/offboarding',
        dedupeKey: `resignation-submitted:${created.id}`,
      });
    }
    return created;
  }

  async approveResignation(id: string, dto: ApproveResignationDto, actor: AuthUserContext) {
    if (isFinanceUser(actor) && !isHrAdmin(actor)) {
      throw new ForbiddenException('Finance role cannot approve employee resignations');
    }
    const proc = await this.prisma.offboardingProcess.findUnique({ where: { id } });
    if (!proc) throw new NotFoundException('Offboarding process not found');
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'offboarding',
      PermissionAction.APPROVE,
    );
    if (visibleIds !== null && !visibleIds.includes(proc.employeeId)) {
      throw new ForbiddenException('Not authorized to approve resignation outside your scope');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: proc.employeeId },
        data: { employmentStatus: EmploymentStatus.NOTICE_PERIOD },
      });
      await tx.offboardingTask.updateMany({
        where: { offboardingProcessId: id, category: 'APPROVAL' },
        data: { status: TaskStatus.COMPLETED, completedAt: new Date(), completedByUserId: actor.userId },
      });
      return tx.offboardingProcess.update({
        where: { id },
        data: {
          resignationApproved: true,
          approvedLastDay: new Date(dto.approvedLastDay),
          approvedByUserId: actor.userId,
        },
        include: { tasks: true },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'RESIGNATION_APPROVED',
      entityType: 'OffboardingProcess',
      entityId: id,
      afterData: { approvedLastDay: dto.approvedLastDay },
    });
    return updated;
  }

  async recordExitInterview(id: string, dto: ExitInterviewDto, actor: AuthUserContext) {
    if (isFinanceUser(actor) && !isHrAdmin(actor)) {
      throw new ForbiddenException('Finance role cannot access or record exit interviews');
    }
    const proc = await this.prisma.offboardingProcess.findUnique({ where: { id } });
    if (!proc) throw new NotFoundException('Offboarding process not found');
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'offboarding',
      PermissionAction.UPDATE,
    );
    if (visibleIds !== null && !visibleIds.includes(proc.employeeId)) {
      throw new ForbiddenException('Not authorized to record exit interview outside your scope');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.offboardingTask.updateMany({
        where: { offboardingProcessId: id, category: 'EXIT_INTERVIEW' },
        data: { status: TaskStatus.COMPLETED, completedAt: new Date(), completedByUserId: actor.userId },
      });
      return tx.offboardingProcess.update({
        where: { id },
        data: { exitInterviewNotes: dto.notes, exitInterviewRating: dto.rating },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EXIT_INTERVIEW_RECORDED',
      entityType: 'OffboardingProcess',
      entityId: id,
    });
    return updated;
  }

  async verifyAssetClearance(id: string, actor: AuthUserContext) {
    if (isFinanceUser(actor) && !isHrAdmin(actor)) {
      throw new ForbiddenException('Finance role cannot verify physical asset clearance');
    }
    const proc = await this.prisma.offboardingProcess.findUnique({ where: { id } });
    if (!proc) throw new NotFoundException('Offboarding process not found');
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'offboarding',
      PermissionAction.READ,
    );
    if (visibleIds !== null && !visibleIds.includes(proc.employeeId)) {
      throw new ForbiddenException('Not authorized to verify asset clearance outside your scope');
    }

    const unreturned = await this.prisma.assetAllocation.count({
      where: { employeeId: proc.employeeId, returnedAt: null },
    });
    if (unreturned > 0) {
      throw new BadRequestException(
        `Cannot clear asset return: ${unreturned} company asset(s) remain unreturned by this employee`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.offboardingTask.updateMany({
        where: { offboardingProcessId: id, category: 'ASSETS' },
        data: { status: TaskStatus.COMPLETED, completedAt: new Date(), completedByUserId: actor.userId },
      });
      return tx.offboardingProcess.update({
        where: { id },
        data: { assetClearanceDone: true },
      });
    });
  }

  async calculateFnfSettlement(id: string, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && !isFinanceUser(actor)) {
      throw new ForbiddenException('Only HR Admin or Finance can calculate FnF settlement');
    }
    const proc = await this.prisma.offboardingProcess.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!proc) throw new NotFoundException('Offboarding process not found');

    const lastDay = proc.approvedLastDay ?? proc.requestedLastDay;
    const daysWorkedInExitMonth = lastDay.getUTCDate();
    const totalDaysInExitMonth = new Date(
      Date.UTC(lastDay.getUTCFullYear(), lastDay.getUTCMonth() + 1, 0),
    ).getUTCDate();

    const salary = await this.prisma.employeeSalaryAssignment.findFirst({
      where: { employeeId: proc.employeeId },
      orderBy: { effectiveFrom: 'desc' },
    });
    const monthlyGross = salary ? new Decimal(salary.monthlyGross.toString()) : new Decimal(0);
    const proratedSalary = monthlyGross
      .times(daysWorkedInExitMonth)
      .div(totalDaysInExitMonth)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const encashableLeave = await this.prisma.leaveBalance.findMany({
      where: {
        employeeId: proc.employeeId,
        year: lastDay.getUTCFullYear(),
        leaveType: { code: { in: ['EL', 'AL'] } },
      },
    });
    const encashDays = encashableLeave.reduce(
      (acc, b) => acc.plus(new Decimal(b.availableDays.toString())),
      new Decimal(0),
    );
    const perDayRate = monthlyGross.div(30);
    const leaveEncashment = perDayRate
      .times(encashDays)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const fnfTotal = proratedSalary.plus(leaveEncashment).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const fnfNotes = `Prorated salary (${daysWorkedInExitMonth}/${totalDaysInExitMonth} days): ${formatINR(proratedSalary)} + Leave encashment (${encashDays.toFixed(2)} days): ${formatINR(leaveEncashment)}`;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.offboardingTask.updateMany({
        where: { offboardingProcessId: id, category: 'FINANCE' },
        data: { status: TaskStatus.COMPLETED, completedAt: new Date(), completedByUserId: actor.userId },
      });
      return tx.offboardingProcess.update({
        where: { id },
        data: {
          fnfPayableAmount: new Prisma.Decimal(fnfTotal.toFixed(2)),
          fnfNotes,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'FNF_SETTLEMENT_CALCULATED',
      entityType: 'OffboardingProcess',
      entityId: id,
      afterData: { fnfPayableAmount: fnfTotal.toFixed(2), fnfNotes },
    });

    return updated;
  }

  async completeOffboarding(id: string, actor: AuthUserContext) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'offboarding', PermissionAction.APPROVE) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can complete employee offboarding');
    }
    if (isFinanceUser(actor) && !isHrAdmin(actor)) {
      throw new ForbiddenException('Finance role cannot deactivate employee accounts during offboarding');
    }
    const proc = await this.prisma.offboardingProcess.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!proc) throw new NotFoundException('Offboarding process not found');
    if (!proc.assetClearanceDone) {
      throw new BadRequestException('Asset return clearance must be verified before completing offboarding');
    }

    const exitDate = proc.approvedLastDay ?? proc.requestedLastDay;
    const now = new Date();

    const completed = await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: proc.employeeId },
        data: { employmentStatus: EmploymentStatus.RESIGNED, exitDate },
      });
      if (proc.employee.userId) {
        await tx.user.update({
          where: { id: proc.employee.userId },
          data: { status: UserStatus.INACTIVE, tokenVersion: { increment: 1 } },
        });
        await tx.refreshToken.updateMany({
          where: { userId: proc.employee.userId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      await tx.employmentHistory.create({
        data: {
          employeeId: proc.employeeId,
          effectiveDate: exitDate,
          changeType: 'OFFBOARDED',
          status: EmploymentStatus.RESIGNED,
          remarks: `Offboarding completed. ${proc.fnfNotes || ''}`,
          changedById: actor.userId,
        },
      });
      await tx.clientAssignment.updateMany({
        where: { employeeId: proc.employeeId, isActive: true },
        data: { isActive: false, endDate: exitDate },
      });
      await tx.offboardingTask.updateMany({
        where: { offboardingProcessId: id, status: TaskStatus.PENDING },
        data: { status: TaskStatus.COMPLETED, completedAt: now, completedByUserId: actor.userId },
      });
      return tx.offboardingProcess.update({
        where: { id },
        data: {
          status: LifecycleStatus.COMPLETED,
          accountDeactivatedAt: now,
          completedAt: now,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFBOARDING_COMPLETED',
      entityType: 'OffboardingProcess',
      entityId: id,
      afterData: { employeeId: proc.employeeId, exitDate },
    });
    return completed;
  }

  async generateLetterPdf(id: string, type: 'experience' | 'relieving', actor: AuthUserContext) {
    const proc = await this.prisma.offboardingProcess.findUnique({
      where: { id },
      include: {
        employee: { include: { department: true, designation: true } },
      },
    });
    if (!proc) throw new NotFoundException('Offboarding process not found');

    const scope = hasPermission(actor, 'offboarding', PermissionAction.READ);
    if (isFinanceUser(actor) && !isHrAdmin(actor) && proc.employeeId !== actor.employeeId) {
      throw new ForbiddenException('Finance role cannot download HR experience/relieving letters for other employees');
    }
    if (scope !== PermissionScope.ALL) {
      const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
        actor,
        'offboarding',
        PermissionAction.READ,
      );
      if (visibleIds !== null && !visibleIds.includes(proc.employeeId)) {
        throw new ForbiddenException('Not authorized to download letter');
      }
    }

    const company = await this.prisma.companySetting.findFirst();
    const companyName = company?.companyName || 'WorkforceOS India Pvt. Ltd.';
    const empName = `${proc.employee.firstName} ${proc.employee.lastName}`;
    const joinStr = proc.employee.joiningDate.toISOString().slice(0, 10);
    const exitStr = (proc.approvedLastDay ?? proc.requestedLastDay).toISOString().slice(0, 10);

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 54 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).fillColor('#0F172A').text(companyName);
      doc.fontSize(9).fillColor('#64748B').text(`${company?.addressLine1 || ''}, ${company?.city || 'Bengaluru'}`);
      doc.moveDown(1.5);
      doc
        .fontSize(14)
        .fillColor('#2563EB')
        .text(type === 'experience' ? 'EXPERIENCE CERTIFICATE' : 'RELIEVING LETTER', {
          underline: true,
        });
      doc.moveDown(1);
      doc.fontSize(10.5).fillColor('#0F172A');
      doc.text(`Date: ${new Date().toISOString().slice(0, 10)}`);
      doc.moveDown(1);
      if (type === 'experience') {
        doc.text(
          `This is to certify that ${empName} (Employee Code: ${proc.employee.employeeCode}) was employed with ${companyName} from ${joinStr} to ${exitStr} in the capacity of ${proc.employee.designation.title}, ${proc.employee.department.name}.`,
          { lineGap: 5 },
        );
        doc.moveDown(1);
        doc.text(
          'During their tenure, their conduct and professional performance were found to be satisfactory. We wish them every success in their future endeavors.',
          { lineGap: 5 },
        );
      } else {
        doc.text(
          `Dear ${empName},`,
        );
        doc.moveDown(0.8);
        doc.text(
          `With reference to your resignation dated ${proc.resignationDate.toISOString().slice(0, 10)}, we confirm that you have been relieved from your duties as ${proc.employee.designation.title} effective close of business hours on ${exitStr}.`,
          { lineGap: 5 },
        );
        doc.moveDown(0.8);
        doc.text(
          `All handover formalities and company clearances have been recorded. Full & Final settlement details: ${proc.fnfNotes || 'Processed per company policy'}.`,
          { lineGap: 5 },
        );
      }
      doc.moveDown(2.5);
      doc.text('For ' + companyName);
      doc.moveDown(1.5);
      doc.text('Authorized Signatory — Human Resources');
      doc.end();
    });

    return {
      buffer,
      fileName: `${proc.employee.employeeCode}-${type}-letter.pdf`,
    };
  }
}

@ApiTags('Offboarding')
@ApiBearerAuth()
@Controller('offboarding')
export class OffboardingController {
  constructor(private readonly service: OffboardingService) {}

  @Get()
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List offboarding cases' })
  findAll(@CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(actor);
  }

  @Post('resign')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit resignation and start offboarding checklist' })
  submit(@Body() dto: SubmitResignationDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.submitResignation(dto, actor);
  }

  @Post(':id/approve')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Approve resignation and set last working day' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveResignationDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.approveResignation(id, dto, actor);
  }

  @Post(':id/exit-interview')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Record exit interview feedback' })
  exitInterview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExitInterviewDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.recordExitInterview(id, dto, actor);
  }

  @Post(':id/asset-clearance')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Verify all company assets have been returned' })
  assetClearance(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.verifyAssetClearance(id, actor);
  }

  @Post(':id/fnf')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Compute Full & Final (FnF) settlement' })
  fnf(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.calculateFnfSettlement(id, actor);
  }

  @Post(':id/complete')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Complete offboarding and deactivate user login while preserving records' })
  complete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.completeOffboarding(id, actor);
  }

  @Get(':id/letters/:type')
  @RequirePermissions({ module: 'offboarding', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Download Experience or Relieving Letter PDF' })
  async downloadLetter(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('type') type: 'experience' | 'relieving',
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, fileName } = await this.service.generateLetterPdf(
      id,
      type === 'relieving' ? 'relieving' : 'experience',
      actor,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return new StreamableFile(buffer);
  }
}

@Module({
  controllers: [OffboardingController],
  providers: [OffboardingService],
  exports: [OffboardingService],
})
export class OffboardingModule {}
