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
import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateDepartmentDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  parentDepartmentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  headEmployeeId?: string | null;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  parentDepartmentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  headEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.DepartmentWhereInput = {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.department.findMany({
        where,
        include: {
          parentDepartment: { select: { id: true, name: true, code: true } },
          headEmployee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          _count: {
            select: {
              employees: { where: { deletedAt: null } },
              teams: true,
            },
          },
        },
        orderBy: { name: 'asc' },
        skip,
        take: query.limit,
      }),
      this.prisma.department.count({ where }),
    ]);
    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async create(dto: CreateDepartmentDto, actor: AuthUserContext) {
    const code = dto.code.trim().toUpperCase();
    const created = await this.prisma.department.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description,
        parentDepartmentId: dto.parentDepartmentId || null,
        headEmployeeId: dto.headEmployeeId || null,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async update(id: string, dto: UpdateDepartmentDto, actor: AuthUserContext) {
    const existing = await this.prisma.department.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Department not found');

    if (dto.parentDepartmentId === id) {
      throw new BadRequestException('A department cannot be its own parent');
    }

    if (dto.parentDepartmentId) {
      // Prevent circular department hierarchy
      let currentParentId: string | null = dto.parentDepartmentId;
      while (currentParentId) {
        if (currentParentId === id) {
          throw new BadRequestException('Circular department hierarchy detected');
        }
        const parent: { parentDepartmentId: string | null } | null =
          await this.prisma.department.findUnique({
            where: { id: currentParentId },
            select: { parentDepartmentId: true },
          });
        currentParentId = parent?.parentDepartmentId ?? null;
      }
    }

    const updated = await this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.parentDepartmentId !== undefined
          ? { parentDepartmentId: dto.parentDepartmentId || null }
          : {}),
        ...(dto.headEmployeeId !== undefined ? { headEmployeeId: dto.headEmployeeId || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async remove(id: string, reassignToDepartmentId: string | undefined, actor: AuthUserContext) {
    const dept = await this.prisma.department.findFirst({ where: { id, deletedAt: null } });
    if (!dept) throw new NotFoundException('Department not found');

    const activeEmployees = await this.prisma.employee.count({
      where: {
        departmentId: id,
        deletedAt: null,
        employmentStatus: { in: ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'] },
      },
    });

    if (activeEmployees > 0 && !reassignToDepartmentId) {
      throw new BadRequestException(
        `Cannot delete department with ${activeEmployees} active employee(s). Reassign employees first or pass reassignToDepartmentId.`,
      );
    }

    if (reassignToDepartmentId) {
      if (reassignToDepartmentId === id) {
        throw new BadRequestException('Cannot reassign employees to the department being deleted');
      }
      const target = await this.prisma.department.findFirst({
        where: { id: reassignToDepartmentId, deletedAt: null },
      });
      if (!target) throw new NotFoundException('Target reassignment department not found');
    }

    await this.prisma.$transaction(async (tx) => {
      if (reassignToDepartmentId) {
        await tx.employee.updateMany({
          where: { departmentId: id, deletedAt: null },
          data: { departmentId: reassignToDepartmentId },
        });
      }
      await tx.department.update({
        where: { id },
        data: { isActive: false, deletedAt: new Date() },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DEPARTMENT_DELETED',
      entityType: 'Department',
      entityId: id,
      beforeData: dept,
      metadata: { reassignToDepartmentId },
    });

    return { deleted: true };
  }
}

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly service: DepartmentsService) {}

  @Get()
  @RequirePermissions({ module: 'departments', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List departments' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Post()
  @RequirePermissions({ module: 'departments', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create department' })
  create(@Body() dto: CreateDepartmentDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'departments', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update department' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'departments', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Delete department safely after verifying or reassigning active employees' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('reassignToDepartmentId') reassignToDepartmentId: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.remove(id, reassignToDepartmentId, actor);
  }
}

@Module({
  controllers: [DepartmentsController],
  providers: [DepartmentsService],
  exports: [DepartmentsService],
})
export class DepartmentsModule {}
