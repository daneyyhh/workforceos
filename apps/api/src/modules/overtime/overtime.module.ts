import {
  Body,
  Controller,
  Get,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OvertimeCategory, OvertimeStatus, PermissionAction } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OvertimeService } from './overtime.service';

export class CreateOvertimeRequestDto {
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsString()
  workDate!: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  requestedMinutes?: number;

  @IsOptional()
  @IsEnum(OvertimeCategory)
  category?: OvertimeCategory;

  @IsString()
  @MinLength(3)
  reason!: string;
}

export class ApproveOvertimeDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  approvedMinutes?: number;

  @IsOptional()
  @IsString()
  comments?: string;
}

export class RejectOvertimeDto {
  @IsOptional()
  @IsString()
  comments?: string;
}

@ApiTags('Overtime')
@ApiBearerAuth()
@Controller('overtime')
export class OvertimeController {
  constructor(private readonly service: OvertimeService) {}

  @Get('requests')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List overtime requests filtered by RBAC scope' })
  listRequests(
    @CurrentUser() actor: AuthUserContext,
    @Query('status') status?: OvertimeStatus,
    @Query('category') category?: OvertimeCategory,
    @Query('employeeId') employeeId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listRequests(
      {
        status,
        category,
        employeeId,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      actor,
    );
  }

  @Post('requests')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit an overtime request with policy limit validation' })
  createRequest(@Body() dto: CreateOvertimeRequestDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createRequest(dto, actor);
  }

  @Post('requests/:id/manager-approve')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Manager approval stage for overtime request' })
  managerApprove(
    @Param('id') id: string,
    @Body() dto: ApproveOvertimeDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.managerApprove(id, dto, actor);
  }

  @Post('requests/:id/hr-approve')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'HR final approval creating payroll-ready OvertimeRecord' })
  hrApprove(
    @Param('id') id: string,
    @Body() dto: ApproveOvertimeDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.hrApprove(id, dto, actor);
  }

  @Post('requests/:id/reject')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.REJECT })
  @ApiOperation({ summary: 'Reject overtime request' })
  rejectRequest(
    @Param('id') id: string,
    @Body() dto: RejectOvertimeDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.rejectRequest(id, dto, actor);
  }

  @Post('requests/:id/cancel')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Cancel own pending overtime request' })
  cancelRequest(@Param('id') id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.cancelRequest(id, actor);
  }

  @Get('records')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List approved overtime records & payroll lock state' })
  listRecords(
    @CurrentUser() actor: AuthUserContext,
    @Query('isPaid') isPaid?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.service.listRecords({ isPaid, employeeId }, actor);
  }

  @Get('reports/summary')
  @RequirePermissions({ module: 'overtime', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get overtime category & payout summary' })
  summary(@CurrentUser() actor: AuthUserContext) {
    return this.service.getSummaryReport(actor);
  }
}

@Module({
  imports: [AuditLogsModule, NotificationsModule],
  controllers: [OvertimeController],
  providers: [OvertimeService],
  exports: [OvertimeService],
})
export class OvertimeModule {}
