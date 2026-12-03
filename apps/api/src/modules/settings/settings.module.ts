import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, Module, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { PayrollDivisorPolicy, PermissionAction, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, CurrentUser, RequirePermissions, isHrAdmin } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class UpdateCompanySettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registrationNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  panNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tanNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pfEstablishmentCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  esiCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ enum: PayrollDivisorPolicy })
  @IsOptional()
  @IsEnum(PayrollDivisorPolicy)
  payrollDivisorPolicy?: PayrollDivisorPolicy;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  paidLeavePaidInPayroll?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  financeCanFinalizePayroll?: boolean;
}

export class UpdateAttendancePolicyDto {
  @ApiPropertyOptional({ type: [Number], example: [1, 2, 3, 4, 5] })
  @IsOptional()
  @IsArray()
  workingDays?: number[];

  @ApiPropertyOptional({ example: '09:30' })
  @IsOptional()
  @IsString()
  officeStartTime?: string;

  @ApiPropertyOptional({ example: '18:30' })
  @IsOptional()
  @IsString()
  officeEndTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  attendanceGraceMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(600)
  halfDayMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(240)
  @Max(960)
  overtimeThresholdMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  leaveYearStartMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(28)
  payrollDayOfMonth?: number;
}

export class UpdateNotificationSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  birthdayReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  anniversaryReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  probationReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  documentExpiryReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attendanceReminders?: boolean;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async ensureSettings() {
    const existing = await this.prisma.companySetting.findFirst();
    if (existing) return existing;
    return this.prisma.companySetting.create({
      data: {
        companyName: 'WorkforceOS',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
  }

  getCompany() {
    return this.ensureSettings();
  }

  async updateCompany(dto: UpdateCompanySettingsDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can modify company and statutory settings');
    }
    const existing = await this.ensureSettings();
    const updated = await this.prisma.companySetting.update({
      where: { id: existing.id },
      data: {
        ...dto,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'COMPANY_SETTINGS_UPDATED',
      entityType: 'CompanySetting',
      entityId: existing.id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async getAttendancePolicy() {
    const s = await this.ensureSettings();
    return {
      workingDays: s.workingDays,
      officeStartTime: s.officeStartTime,
      officeEndTime: s.officeEndTime,
      attendanceGraceMinutes: s.attendanceGraceMinutes,
      halfDayMinutes: s.halfDayMinutes,
      overtimeThresholdMins: s.overtimeThresholdMins,
      leaveYearStartMonth: s.leaveYearStartMonth,
      payrollDayOfMonth: s.payrollDayOfMonth,
    };
  }

  async updateAttendancePolicy(dto: UpdateAttendancePolicyDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can modify attendance and payroll policies');
    }
    const existing = await this.ensureSettings();
    if (dto.workingDays && dto.workingDays.some((d) => d < 0 || d > 6)) {
      throw new BadRequestException('workingDays values must be between 0 (Sunday) and 6 (Saturday)');
    }
    await this.prisma.companySetting.update({
      where: { id: existing.id },
      data: {
        ...(dto.workingDays !== undefined
          ? { workingDays: dto.workingDays as Prisma.InputJsonValue }
          : {}),
        ...(dto.officeStartTime !== undefined ? { officeStartTime: dto.officeStartTime } : {}),
        ...(dto.officeEndTime !== undefined ? { officeEndTime: dto.officeEndTime } : {}),
        ...(dto.attendanceGraceMinutes !== undefined
          ? { attendanceGraceMinutes: dto.attendanceGraceMinutes }
          : {}),
        ...(dto.halfDayMinutes !== undefined ? { halfDayMinutes: dto.halfDayMinutes } : {}),
        ...(dto.overtimeThresholdMins !== undefined
          ? { overtimeThresholdMins: dto.overtimeThresholdMins }
          : {}),
        ...(dto.leaveYearStartMonth !== undefined
          ? { leaveYearStartMonth: dto.leaveYearStartMonth }
          : {}),
        ...(dto.payrollDayOfMonth !== undefined ? { payrollDayOfMonth: dto.payrollDayOfMonth } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_POLICY_UPDATED',
      entityType: 'CompanySetting',
      entityId: existing.id,
      beforeData: {
        workingDays: existing.workingDays,
        officeStartTime: existing.officeStartTime,
        officeEndTime: existing.officeEndTime,
      },
      afterData: dto,
    });
    return this.getAttendancePolicy();
  }

  async getNotificationSettings() {
    const s = await this.ensureSettings();
    return s.notificationConfig;
  }

  async updateNotificationSettings(dto: UpdateNotificationSettingsDto, actor: AuthUserContext) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can modify organization notification settings');
    }
    const existing = await this.ensureSettings();
    const current = (existing.notificationConfig ?? {}) as Record<string, boolean>;
    const next = { ...current, ...dto };
    const updated = await this.prisma.companySetting.update({
      where: { id: existing.id },
      data: { notificationConfig: next as Prisma.InputJsonValue },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'NOTIFICATION_SETTINGS_UPDATED',
      entityType: 'CompanySetting',
      entityId: existing.id,
      beforeData: current,
      afterData: next,
    });
    return updated.notificationConfig;
  }
}

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get('company')
  @RequirePermissions({ module: 'settings', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get company profile and statutory identifiers' })
  company() {
    return this.service.getCompany();
  }

  @Patch('company')
  @RequirePermissions({ module: 'settings', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update company profile' })
  updateCompany(@Body() dto: UpdateCompanySettingsDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.updateCompany(dto, actor);
  }

  @Get('attendance-policy')
  @RequirePermissions({ module: 'settings', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get attendance and working-day policy' })
  attendancePolicy() {
    return this.service.getAttendancePolicy();
  }

  @Patch('attendance-policy')
  @RequirePermissions({ module: 'settings', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update attendance and working-day policy' })
  updateAttendancePolicy(
    @Body() dto: UpdateAttendancePolicyDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateAttendancePolicy(dto, actor);
  }

  @Get('notifications')
  @RequirePermissions({ module: 'settings', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get organisation notification settings' })
  notificationSettings() {
    return this.service.getNotificationSettings();
  }

  @Patch('notifications')
  @RequirePermissions({ module: 'settings', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update organisation notification settings' })
  updateNotificationSettings(
    @Body() dto: UpdateNotificationSettingsDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateNotificationSettings(dto, actor);
  }
}

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
