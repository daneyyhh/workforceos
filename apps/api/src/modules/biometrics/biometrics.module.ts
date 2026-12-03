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
import { BiometricProviderType, PermissionAction } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AttendanceV2Module } from '../attendance-v2/attendance-v2.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BiometricsService } from './biometrics.service';

export class CreateBiometricDeviceDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name!: string;

  @IsEnum(BiometricProviderType)
  provider!: BiometricProviderType;

  @IsOptional()
  @IsUUID()
  officeLocationId?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, unknown>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  syncIntervalMinutes?: number;
}

export class UpdateBiometricDeviceDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUUID()
  officeLocationId?: string;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, unknown>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  syncIntervalMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertDeviceMappingDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  deviceUserId!: string;

  @IsOptional()
  @IsString()
  badgeNumber?: string;
}

export class TriggerBiometricSyncDto {
  @IsOptional()
  @IsArray()
  rawEvents?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsString()
  csvPayload?: string;

  @IsOptional()
  @IsBoolean()
  allowEmployeeCodeFallback?: boolean;
}

@ApiTags('Biometrics')
@ApiBearerAuth()
@Controller('biometrics')
export class BiometricsController {
  constructor(private readonly service: BiometricsService) {}

  @Get('devices')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List biometric attendance devices (credentials masked)' })
  listDevices() {
    return this.service.listDevices();
  }

  @Post('devices')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register biometric attendance device with AES-256-GCM credentials' })
  createDevice(@Body() dto: CreateBiometricDeviceDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createDevice(dto, actor);
  }

  @Patch('devices/:id')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update biometric device configuration or credentials' })
  updateDevice(
    @Param('id') id: string,
    @Body() dto: UpdateBiometricDeviceDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateDevice(id, dto, actor);
  }

  @Delete('devices/:id')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Deactivate biometric device' })
  deactivateDevice(@Param('id') id: string) {
    return this.service.deactivateDevice(id);
  }

  @Post('devices/:id/test-connection')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Test adapter connectivity for a biometric device' })
  testConnection(@Param('id') id: string) {
    return this.service.testConnection(id);
  }

  @Get('devices/:id/mappings')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List employee-to-device ID mappings' })
  listMappings(@Param('id') id: string) {
    return this.service.listMappings(id);
  }

  @Post('devices/:id/mappings')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Map employee ID to biometric device user ID' })
  upsertMapping(
    @Param('id') id: string,
    @Body() dto: UpsertDeviceMappingDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.upsertMapping(id, dto, actor);
  }

  @Delete('mappings/:mappingId')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Remove biometric device user mapping' })
  deleteMapping(@Param('mappingId') mappingId: string) {
    return this.service.deleteMapping(mappingId);
  }

  @Post('devices/:id/sync')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Synchronize punch logs through device adapter with duplicate prevention' })
  syncDevice(
    @Param('id') id: string,
    @Body() dto: TriggerBiometricSyncDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.syncDevice(id, { ...dto, triggerMode: 'MANUAL' }, actor);
  }

  @Get('sync-logs')
  @RequirePermissions({ module: 'biometrics', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List biometric synchronization history' })
  listSyncLogs(@Query('deviceId') deviceId?: string, @Query('limit') limit?: number) {
    return this.service.listSyncLogs(deviceId, limit ? Number(limit) : 30);
  }
}

@Module({
  imports: [AttendanceV2Module, AuditLogsModule, NotificationsModule],
  controllers: [BiometricsController],
  providers: [BiometricsService],
  exports: [BiometricsService],
})
export class BiometricsModule {}
