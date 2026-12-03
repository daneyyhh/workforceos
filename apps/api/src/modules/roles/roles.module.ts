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
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { PermissionAction, PermissionScope } from '@prisma/client';
import { FOUR_ROLE_CODES, SYSTEM_ROLES } from '@workforceos/shared';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateRoleDto {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class RolePermissionItemDto {
  @ApiProperty()
  @IsUUID('4')
  permissionId!: string;

  @ApiProperty({ enum: PermissionScope })
  @IsEnum(PermissionScope)
  scope!: PermissionScope;
}

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [RolePermissionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RolePermissionItemDto)
  permissions!: RolePermissionItemDto[];
}

export class UpdateRoleDto {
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
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  findAllRoles() {
    return this.prisma.role.findMany({
      where: { code: { in: [...FOUR_ROLE_CODES] } },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: { select: { userRoles: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  findAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });
  }

  async createRole(_dto: CreateRoleDto, _actor: AuthUserContext) {
    throw new BadRequestException(
      'WorkforceOS enforces a strict four-role architecture (HR_ADMIN, FINANCE, MANAGER, EMPLOYEE). Additional roles cannot be created.',
    );
  }

  async updateRole(id: string, dto: UpdateRoleDto, actor: AuthUserContext) {
    const existing = await this.prisma.role.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Role not found');
    if (dto.isActive === false) {
      throw new BadRequestException('Predefined roles cannot be deactivated');
    }
    const updated = await this.prisma.role.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROLE_UPDATED',
      entityType: 'Role',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async setRolePermissions(id: string, dto: UpdateRolePermissionsDto, actor: AuthUserContext) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { rolePermissions: true },
    });
    if (!role) throw new NotFoundException('Role not found');
    if (role.code === SYSTEM_ROLES.HR_ADMIN) {
      throw new BadRequestException('HR Admin permissions cannot be restricted');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (dto.permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: dto.permissions.map((p) => ({
            roleId: id,
            permissionId: p.permissionId,
            scope: p.scope,
          })),
        });
      }
      // Refresh tokenVersion for users in this role so permission changes apply cleanly
      await tx.user.updateMany({
        where: { userRole: { roleId: id } },
        data: { tokenVersion: { increment: 1 } },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'Role',
      entityId: id,
      beforeData: role.rolePermissions,
      afterData: dto.permissions,
    });

    return this.prisma.role.findUnique({
      where: { id },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }

  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Role not found');
    throw new BadRequestException('Predefined roles cannot be deleted in the four-role architecture');
  }
}

@ApiTags('Roles & Permissions')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions({ module: 'roles', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List the four predefined roles and assigned permissions' })
  findAllRoles() {
    return this.rolesService.findAllRoles();
  }

  @Get('permissions')
  @RequirePermissions({ module: 'roles', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List all available system permissions' })
  findAllPermissions() {
    return this.rolesService.findAllPermissions();
  }

  @Post()
  @RequirePermissions({ module: 'roles', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Role creation disabled in four-role RBAC mode' })
  createRole(@Body() dto: CreateRoleDto, @CurrentUser() actor: AuthUserContext) {
    return this.rolesService.createRole(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'roles', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update predefined role description/label' })
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.rolesService.updateRole(id, dto, actor);
  }

  @Put(':id/permissions')
  @RequirePermissions({ module: 'roles', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update permission grants for a predefined role' })
  setRolePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.rolesService.setRolePermissions(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'roles', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Role deletion disabled for predefined roles' })
  deleteRole(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.deleteRole(id);
  }
}

@Module({
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService],
})
export class RolesModule {}
