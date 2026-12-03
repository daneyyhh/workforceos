import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AttendanceMode,
  AvailabilityStatus,
  AvailabilityType,
  PermissionAction,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AttendanceV2Module } from '../attendance-v2/attendance-v2.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkforceScheduler } from './workforce.scheduler';
import { WorkforceService } from './workforce.service';

export class CreateAvailabilityDto {
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsEnum(AvailabilityType)
  availabilityType!: AvailabilityType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  preferredStartTime?: string;

  @IsOptional()
  @IsString()
  preferredEndTime?: string;

  @IsOptional()
  @IsUUID()
  preferredShiftId?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  autoApprove?: boolean;
}

export class AvailabilityDecisionDto {
  @IsOptional()
  @IsString()
  comments?: string;
}

@ApiTags('Workforce V2')
@ApiBearerAuth()
@Controller('workforce')
export class WorkforceController {
  constructor(private readonly service: WorkforceService) {}

  @Get('availability')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List employee availability & recurring schedule preferences' })
  listAvailability(
    @CurrentUser() actor: AuthUserContext,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: AvailabilityStatus,
    @Query('availabilityType') availabilityType?: AvailabilityType,
  ) {
    return this.service.listAvailability({ employeeId, status, availabilityType }, actor);
  }

  @Post('availability')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit employee availability pattern or temporary override' })
  createAvailability(
    @Body() dto: CreateAvailabilityDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.createAvailability(dto, actor);
  }

  @Post('availability/:id/approve')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Approve availability preference or override' })
  approveAvailability(
    @Param('id') id: string,
    @Body() dto: AvailabilityDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.decideAvailability(id, true, dto.comments, actor);
  }

  @Post('availability/:id/reject')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.REJECT })
  @ApiOperation({ summary: 'Reject availability request' })
  rejectAvailability(
    @Param('id') id: string,
    @Body() dto: AvailabilityDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.decideAvailability(id, false, dto.comments, actor);
  }

  @Delete('availability/:id')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Remove availability entry' })
  deleteAvailability(@Param('id') id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.deleteAvailability(id, actor);
  }

  @Get('availability/department-overview')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Daily department availability headcount summary for schedulers' })
  departmentOverview(
    @CurrentUser() actor: AuthUserContext,
    @Query('departmentId') departmentId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('days') days?: number,
  ) {
    return this.service.getDepartmentAvailabilityOverview(
      { departmentId, fromDate, days: days ? Number(days) : undefined },
      actor,
    );
  }

  @Get('dashboard')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Advanced Workforce Dashboard KPIs across offices, modes, overtime, biometrics & anomalies' })
  dashboard(
    @CurrentUser() actor: AuthUserContext,
    @Query('departmentId') departmentId?: string,
    @Query('officeLocationId') officeLocationId?: string,
    @Query('shiftId') shiftId?: string,
    @Query('attendanceMode') attendanceMode?: AttendanceMode,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getWorkforceDashboard(
      { departmentId, officeLocationId, shiftId, attendanceMode, fromDate, toDate },
      actor,
    );
  }

  @Get('manager-portal')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Manager portal unified queue (attendance, swaps, overtime, availability, anomalies)' })
  managerPortal(@CurrentUser() actor: AuthUserContext) {
    return this.service.getManagerPortal(actor);
  }
}

@Module({
  imports: [AttendanceV2Module, AuditLogsModule, NotificationsModule],
  controllers: [WorkforceController],
  providers: [WorkforceService, WorkforceScheduler],
  exports: [WorkforceService],
})
export class WorkforceModule {}
