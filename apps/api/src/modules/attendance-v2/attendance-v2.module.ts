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
import {
  AnomalySeverity,
  AnomalyStatus,
  AnomalyType,
  AttendanceMode,
  AttendanceSource,
  GeolocationVerificationStatus,
  PermissionAction,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AttendanceAnomalyService } from './attendance-anomaly.service';
import { AttendancePolicyEngine } from './attendance-policy.engine';
import { AttendanceV2Service } from './attendance-v2.service';

export class LocationCheckInDto {
  @IsOptional()
  @IsEnum(AttendanceMode)
  attendanceMode?: AttendanceMode;

  @IsOptional()
  @IsUUID()
  officeLocationId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracyMeters?: number;

  @IsOptional()
  @IsBoolean()
  consentGranted?: boolean;

  @IsOptional()
  @IsString()
  consentTextVersion?: string;

  @IsOptional()
  @IsString()
  reasonNote?: string;

  @IsOptional()
  @IsBoolean()
  locationUnavailable?: boolean;

  @IsOptional()
  @IsEnum(AttendanceSource)
  source?: AttendanceSource;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class LocationCheckOutDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracyMeters?: number;

  @IsOptional()
  @IsBoolean()
  consentGranted?: boolean;

  @IsOptional()
  @IsString()
  consentTextVersion?: string;

  @IsOptional()
  @IsString()
  reasonNote?: string;

  @IsOptional()
  @IsBoolean()
  locationUnavailable?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpsertOfficeLocationDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  addressLine1?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(25)
  @Max(50000)
  defaultRadiusMeters?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertGeofencePolicyDto {
  @IsString()
  name!: string;

  @IsUUID()
  officeLocationId!: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(25)
  @Max(50000)
  radiusMeters?: number;

  @IsOptional()
  @IsArray()
  allowedModes?: string[];

  @IsOptional()
  @IsBoolean()
  requireGeofenceForOffice?: boolean;

  @IsOptional()
  @IsBoolean()
  allowOutsideWithReason?: boolean;

  @IsOptional()
  @IsBoolean()
  allowFallbackRegularization?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertWorkforcePolicyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsString()
  officeStartTime?: string;

  @IsOptional()
  @IsString()
  officeEndTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  graceMinutesLate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  graceMinutesEarly?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  halfDayMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(120)
  fullDayMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  breakExpectedMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minRestHoursBetweenShifts?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(120)
  overtimeThresholdMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  maxDailyOvertimeMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  maxMonthlyOvertimeMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  defaultOvertimeMultiplier?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  holidayOvertimeMultiplier?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  weekendOvertimeMultiplier?: number;

  @IsOptional()
  @IsBoolean()
  requireDualOvertimeApproval?: boolean;

  @IsOptional()
  @IsBoolean()
  allowWfhMode?: boolean;

  @IsOptional()
  @IsBoolean()
  allowFieldMode?: boolean;

  @IsOptional()
  @IsBoolean()
  allowClientSiteMode?: boolean;

  @IsOptional()
  @IsBoolean()
  requireLocationForOfficeCheckIn?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  locationRetentionDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2)
  repeatedLateThresholdPer30Days?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(480)
  excessiveHoursThresholdMinutes?: number;
}

export class ReviewAnomalyDto {
  @IsEnum(AnomalyStatus)
  decisionStatus!: AnomalyStatus;

  @IsString()
  @MinLength(3)
  notes!: string;
}

@ApiTags('Attendance V2')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceV2Controller {
  constructor(
    private readonly service: AttendanceV2Service,
    private readonly anomalyService: AttendanceAnomalyService,
  ) {}

  @Post('location-check-in')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Geolocation & work-mode aware employee check-in (check-in event only)' })
  locationCheckIn(@Body() dto: LocationCheckInDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.locationCheckIn(dto, actor);
  }

  @Post('location-check-out')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Geolocation-aware employee check-out' })
  locationCheckOut(@Body() dto: LocationCheckOutDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.locationCheckOut(dto, actor);
  }

  @Get('locations')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List office locations and active geofences' })
  listLocations() {
    return this.service.listOfficeLocations();
  }

  @Post('locations')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Create office location with coordinates and radius' })
  createLocation(@Body() dto: UpsertOfficeLocationDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createOfficeLocation(dto, actor);
  }

  @Patch('locations/:id')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update office location' })
  updateLocation(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertOfficeLocationDto>,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateOfficeLocation(id, dto, actor);
  }

  @Delete('locations/:id')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Deactivate office location' })
  deleteLocation(@Param('id') id: string) {
    return this.service.deleteOfficeLocation(id);
  }

  @Get('geofences')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List geofence policies' })
  listGeofences() {
    return this.service.listGeofencePolicies();
  }

  @Post('geofences')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Create geofence policy' })
  createGeofence(@Body() dto: UpsertGeofencePolicyDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createGeofencePolicy(dto, actor);
  }

  @Patch('geofences/:id')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update geofence policy' })
  updateGeofence(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertGeofencePolicyDto>,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateGeofencePolicy(id, dto, actor);
  }

  @Delete('geofences/:id')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Delete geofence policy' })
  deleteGeofence(@Param('id') id: string) {
    return this.service.deleteGeofencePolicy(id);
  }

  @Get('policies')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List configurable workforce & attendance policies' })
  listPolicies() {
    return this.service.listWorkforcePolicies();
  }

  @Post('policies')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Create or update workforce attendance policy' })
  upsertPolicy(@Body() dto: UpsertWorkforcePolicyDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.upsertWorkforcePolicy(dto, actor);
  }

  @Get('location-history')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'View location verification history (privacy & RBAC scoped)' })
  locationHistory(
    @CurrentUser() actor: AuthUserContext,
    @Query('employeeId') employeeId?: string,
    @Query('verificationStatus') verificationStatus?: GeolocationVerificationStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.getLocationHistory(
      { employeeId, verificationStatus, page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined },
      actor,
    );
  }

  @Post('location-history/purge-expired')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Anonymize expired geolocation coordinates per retention policy' })
  purgeExpired(@CurrentUser() actor: AuthUserContext) {
    return this.service.purgeExpiredGeolocations(actor);
  }

  @Get('events')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List immutable attendance punch & event log' })
  listEvents(
    @CurrentUser() actor: AuthUserContext,
    @Query('employeeId') employeeId?: string,
    @Query('source') source?: AttendanceSource,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listAttendanceEvents(
      { employeeId, source, page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined },
      actor,
    );
  }

  @Get('anomalies')
  @RequirePermissions({ module: 'attendance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List attendance anomalies awaiting review or resolved' })
  listAnomalies(
    @CurrentUser() actor: AuthUserContext,
    @Query('status') status?: AnomalyStatus,
    @Query('anomalyType') anomalyType?: AnomalyType,
    @Query('severity') severity?: AnomalySeverity,
    @Query('employeeId') employeeId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.anomalyService.listAnomalies(
      {
        status,
        anomalyType,
        severity,
        employeeId,
        fromDate,
        toDate,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      actor,
    );
  }

  @Post('anomalies/scan')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Scan recent attendance logs for missing check-outs & patterns' })
  scanAnomalies(@Query('lookbackDays') lookbackDays?: number) {
    return this.anomalyService.scanOpenAnomalies(lookbackDays ? Number(lookbackDays) : 7);
  }

  @Post('anomalies/:id/review')
  @RequirePermissions({ module: 'workforce', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Review, resolve, dismiss, or escalate an attendance anomaly' })
  reviewAnomaly(
    @Param('id') id: string,
    @Body() dto: ReviewAnomalyDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.anomalyService.reviewAnomaly(id, dto, actor);
  }
}

@Module({
  imports: [AuditLogsModule, NotificationsModule],
  controllers: [AttendanceV2Controller],
  providers: [AttendanceV2Service, AttendancePolicyEngine, AttendanceAnomalyService],
  exports: [AttendanceV2Service, AttendancePolicyEngine, AttendanceAnomalyService],
})
export class AttendanceV2Module {}
