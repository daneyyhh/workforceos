import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionAction, ShiftPatternType, ShiftSwapType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ShiftSchedulingEngine } from './shift-scheduling.engine';
import { ShiftsV2Service } from './shifts-v2.service';

export class UpsertShiftPatternDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsEnum(ShiftPatternType)
  patternType?: ShiftPatternType;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minStaffPerShift?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minRestHours?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  rotationCycleDays?: number;

  @IsOptional()
  @IsArray()
  shiftSequenceIds?: string[];

  @IsOptional()
  @IsArray()
  splitSegments?: Array<{ start: string; end: string }>;

  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

export class BulkAssignShiftsDto {
  @IsUUID()
  shiftId!: string;

  @IsOptional()
  @IsUUID()
  patternId?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  employeeIds?: string[];

  @IsString()
  effectiveFrom!: string;

  @IsOptional()
  @IsString()
  effectiveTo?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  overrideConflicts?: boolean;

  @IsOptional()
  @IsBoolean()
  replaceOpenEnded?: boolean;
}

export class CreateShiftSwapDto {
  @IsOptional()
  @IsEnum(ShiftSwapType)
  requestType?: ShiftSwapType;

  @IsOptional()
  @IsUUID()
  targetEmployeeId?: string;

  @IsUUID()
  requesterShiftId!: string;

  @IsOptional()
  @IsUUID()
  targetShiftId?: string;

  @IsString()
  swapDate!: string;

  @IsString()
  reason!: string;
}

export class SwapDecisionDto {
  @IsOptional()
  @IsString()
  comments?: string;
}

@ApiTags('Shifts V2')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsV2Controller {
  constructor(private readonly service: ShiftsV2Service) {}

  @Get('patterns')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List configurable shift patterns (Fixed, Rotational, Flexible, Night, Split)' })
  listPatterns() {
    return this.service.listPatterns();
  }

  @Post('patterns')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a shift pattern' })
  createPattern(@Body() dto: UpsertShiftPatternDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createPattern(dto, actor);
  }

  @Patch('patterns/:id')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update a shift pattern' })
  updatePattern(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertShiftPatternDto>,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updatePattern(id, dto, actor);
  }

  @Delete('patterns/:id')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Deactivate shift pattern' })
  deletePattern(@Param('id') id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.deletePattern(id, actor);
  }

  @Post('bulk-assign')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Bulk assign shifts with overlap, rest-hour, leave, holiday, and availability checks' })
  bulkAssign(@Body() dto: BulkAssignShiftsDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.bulkAssignShifts(dto, actor);
  }

  @Get('calendar')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get weekly/monthly shift calendar matrix and staffing coverage indicators' })
  calendar(
    @CurrentUser() actor: AuthUserContext,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('departmentId') departmentId?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.service.getShiftCalendar({ fromDate, toDate, departmentId, employeeId }, actor);
  }

  @Get('swaps')
  @RequirePermissions({ module: 'shifts', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List shift swap & replacement requests' })
  listSwaps(@CurrentUser() actor: AuthUserContext) {
    return this.service.listSwapRequests(actor);
  }

  @Post('swaps')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit a shift swap or replacement request' })
  createSwap(@Body() dto: CreateShiftSwapDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createSwapRequest(dto, actor);
  }

  @Post('swaps/:id/accept-target')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Coworker accepts swap request before manager approval' })
  acceptTarget(@Param('id') id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.respondToSwap(id, true, actor);
  }

  @Post('swaps/:id/decline-target')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Coworker declines swap request' })
  declineTarget(@Param('id') id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.respondToSwap(id, false, actor);
  }

  @Post('swaps/:id/approve')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Manager or HR approves shift swap/replacement' })
  approveSwap(
    @Param('id') id: string,
    @Body() dto: SwapDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.decideSwapRequest(id, true, dto.comments, actor);
  }

  @Post('swaps/:id/reject')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Manager or HR rejects shift swap/replacement' })
  rejectSwap(
    @Param('id') id: string,
    @Body() dto: SwapDecisionDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.decideSwapRequest(id, false, dto.comments, actor);
  }
}

@Module({
  imports: [AuditLogsModule, NotificationsModule],
  controllers: [ShiftsV2Controller],
  providers: [ShiftsV2Service, ShiftSchedulingEngine],
  exports: [ShiftsV2Service, ShiftSchedulingEngine],
})
export class ShiftsV2Module {}
