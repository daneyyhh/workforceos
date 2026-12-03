import {
  Body,
  Controller,
  Delete,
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
import { HolidayType, PermissionAction, Prisma } from '@prisma/client';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateHolidayDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsDateString()
  date: string;

  @ApiPropertyOptional({ enum: HolidayType, default: HolidayType.COMPANY })
  @IsOptional()
  @IsEnum(HolidayType)
  type: HolidayType = HolidayType.COMPANY;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isOptional = false;
}

export class UpdateHolidayDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ enum: HolidayType })
  @IsOptional()
  @IsEnum(HolidayType)
  type?: HolidayType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isOptional?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class HolidaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  findAll(year?: number) {
    const where: Prisma.HolidayWhereInput = { isActive: true };
    if (year) {
      where.date = {
        gte: new Date(`${year}-01-01`),
        lte: new Date(`${year}-12-31`),
      };
    }
    return this.prisma.holiday.findMany({
      where,
      orderBy: { date: 'asc' },
    });
  }

  async create(dto: CreateHolidayDto, actor: AuthUserContext) {
    const created = await this.prisma.holiday.create({
      data: {
        name: dto.name.trim(),
        date: new Date(dto.date),
        type: dto.type ?? HolidayType.COMPANY,
        description: dto.description,
        isOptional: dto.isOptional ?? false,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'HOLIDAY_CREATED',
      entityType: 'Holiday',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async update(id: string, dto: UpdateHolidayDto, actor: AuthUserContext) {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Holiday not found');
    const updated = await this.prisma.holiday.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.date !== undefined ? { date: new Date(dto.date) } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.isOptional !== undefined ? { isOptional: dto.isOptional } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'HOLIDAY_UPDATED',
      entityType: 'Holiday',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async remove(id: string, actor: AuthUserContext) {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Holiday not found');
    await this.prisma.holiday.delete({ where: { id } });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'HOLIDAY_DELETED',
      entityType: 'Holiday',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }
}

@ApiTags('Holidays')
@ApiBearerAuth()
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly service: HolidaysService) {}

  @Get()
  @RequirePermissions({ module: 'holidays', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List company holidays' })
  findAll(@Query('year') year?: string) {
    return this.service.findAll(year ? Number(year) : undefined);
  }

  @Post()
  @RequirePermissions({ module: 'holidays', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create holiday' })
  create(@Body() dto: CreateHolidayDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'holidays', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update holiday' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHolidayDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'holidays', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Delete holiday' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.remove(id, actor);
  }
}

@Module({
  controllers: [HolidaysController],
  providers: [HolidaysService],
  exports: [HolidaysService],
})
export class HolidaysModule {}
