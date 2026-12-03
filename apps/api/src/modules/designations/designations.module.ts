import {
  BadRequestException,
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
import { PermissionAction, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateDesignationDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  level = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateDesignationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class DesignationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.DesignationWhereInput = {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.designation.findMany({
        where,
        include: {
          _count: { select: { employees: { where: { deletedAt: null } } } },
        },
        orderBy: [{ level: 'desc' }, { title: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.designation.count({ where }),
    ]);
    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async create(dto: CreateDesignationDto, actor: AuthUserContext) {
    const created = await this.prisma.designation.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        title: dto.title.trim(),
        grade: dto.grade,
        level: dto.level ?? 1,
        description: dto.description,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DESIGNATION_CREATED',
      entityType: 'Designation',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async update(id: string, dto: UpdateDesignationDto, actor: AuthUserContext) {
    const existing = await this.prisma.designation.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Designation not found');
    const updated = await this.prisma.designation.update({ where: { id }, data: dto });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DESIGNATION_UPDATED',
      entityType: 'Designation',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async remove(id: string, actor: AuthUserContext) {
    const existing = await this.prisma.designation.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Designation not found');
    const assigned = await this.prisma.employee.count({
      where: { designationId: id, deletedAt: null },
    });
    if (assigned > 0) {
      throw new BadRequestException(`Cannot delete designation assigned to ${assigned} employee(s)`);
    }
    await this.prisma.designation.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DESIGNATION_DELETED',
      entityType: 'Designation',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }
}

@ApiTags('Designations')
@ApiBearerAuth()
@Controller('designations')
export class DesignationsController {
  constructor(private readonly service: DesignationsService) {}

  @Get()
  @RequirePermissions({ module: 'designations', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List designations' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Post()
  @RequirePermissions({ module: 'designations', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create designation' })
  create(@Body() dto: CreateDesignationDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'designations', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update designation' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDesignationDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'designations', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Delete unused designation' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.remove(id, actor);
  }
}

@Module({
  controllers: [DesignationsController],
  providers: [DesignationsService],
  exports: [DesignationsService],
})
export class DesignationsModule {}
