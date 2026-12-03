import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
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
import { PermissionAction, Prisma, UserStatus } from '@prisma/client';
import { FOUR_ROLE_CODES, SYSTEM_ROLES } from '@workforceos/shared';
import * as bcrypt from 'bcryptjs';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateUserDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({ description: 'Single predefined role ID' })
  @IsOptional()
  @IsUUID('4')
  roleId?: string;

  @ApiPropertyOptional({ type: [String], description: 'Legacy single-element array' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  roleIds?: string[];

  @ApiPropertyOptional({ description: 'Optional employee record to link to this login' })
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ description: 'Single predefined role ID' })
  @IsOptional()
  @IsUUID('4')
  roleId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  roleIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string | null;
}

export class AdminResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  newPassword!: string;
}

function serializeUser<T extends { userRole?: { role: { id: string; code: string; name: string } } | null }>(
  user: T,
) {
  return {
    ...user,
    role: user.userRole?.role ?? null,
    userRoles: user.userRole ? [user.userRole] : [],
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private resolveSingleRoleId(roleId?: string, roleIds?: string[]): string | undefined {
    if (roleId) {
      if (roleIds && roleIds.length > 0 && (roleIds.length !== 1 || roleIds[0] !== roleId)) {
        throw new BadRequestException('WorkforceOS allows exactly one primary role per user');
      }
      return roleId;
    }
    if (roleIds) {
      if (roleIds.length !== 1) {
        throw new BadRequestException('WorkforceOS requires assigning exactly one role per user');
      }
      return roleIds[0];
    }
    return undefined;
  }

  private async validateFourRole(roleId: string) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role || !role.isActive || !(FOUR_ROLE_CODES as readonly string[]).includes(role.code)) {
      throw new BadRequestException(
        'Invalid role. Only HR Admin, Finance, Manager, or Employee roles may be assigned.',
      );
    }
    return role;
  }

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.UserWhereInput = query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' } },
            { employee: { firstName: { contains: query.search, mode: 'insensitive' } } },
            { employee: { lastName: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {};

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          status: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          employee: {
            select: { id: true, employeeCode: true, firstName: true, lastName: true },
          },
          userRole: {
            include: { role: { select: { id: true, code: true, name: true } } },
          },
        },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: items.map((u) => serializeUser(u)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async create(dto: CreateUserDto, actor: AuthUserContext) {
    const singleRoleId = this.resolveSingleRoleId(dto.roleId, dto.roleIds);
    if (!singleRoleId) {
      throw new BadRequestException('Exactly one role is required');
    }
    const role = await this.validateFourRole(singleRoleId);
    const normalizedEmail = dto.email.trim().toLowerCase();

    const dup = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (dup) throw new ConflictException('A user with this email already exists');

    if (dto.employeeId) {
      const emp = await this.prisma.employee.findFirst({
        where: { id: dto.employeeId, deletedAt: null },
      });
      if (!emp) throw new NotFoundException('Employee record not found');
      if (emp.userId) {
        throw new ConflictException('Employee is already linked to another user account');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          status: UserStatus.ACTIVE,
          userRole: { create: { roleId: singleRoleId } },
          notificationPref: { create: {} },
        },
        select: {
          id: true,
          email: true,
          status: true,
          mustChangePassword: true,
          userRole: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
      });

      if (dto.employeeId) {
        await tx.employee.update({
          where: { id: dto.employeeId },
          data: { userId: user.id },
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          status: true,
          mustChangePassword: true,
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          userRole: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      afterData: { email: created.email, roleCode: role.code, employeeId: dto.employeeId ?? null },
    });

    return serializeUser(created);
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUserContext) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: {
        userRole: { include: { role: true } },
        employee: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException('User not found');

    const nextRoleId = this.resolveSingleRoleId(dto.roleId, dto.roleIds);
    const nextRole = nextRoleId ? await this.validateFourRole(nextRoleId) : null;
    const isRoleChanging = Boolean(nextRole && nextRole.id !== existing.userRole?.roleId);
    const isStatusChanging = Boolean(dto.status && dto.status !== existing.status);

    // Prevent self privilege modification or self deactivation
    if (id === actor.userId && (isRoleChanging || (dto.status && dto.status !== UserStatus.ACTIVE))) {
      throw new ForbiddenException('Users cannot alter their own role or deactivate their own account');
    }

    // Protect the last active HR Admin from demotion or deactivation
    const currentlyHrAdmin = existing.userRole?.role.code === SYSTEM_ROLES.HR_ADMIN;
    const losingHrAdmin = isRoleChanging && nextRole!.code !== SYSTEM_ROLES.HR_ADMIN;
    const deactivatingHrAdmin = dto.status !== undefined && dto.status !== UserStatus.ACTIVE;

    if (currentlyHrAdmin && existing.status === UserStatus.ACTIVE && (losingHrAdmin || deactivatingHrAdmin)) {
      const otherActiveHrAdmins = await this.prisma.user.count({
        where: {
          id: { not: id },
          status: UserStatus.ACTIVE,
          userRole: { role: { code: SYSTEM_ROLES.HR_ADMIN } },
        },
      });
      if (otherActiveHrAdmins === 0) {
        throw new BadRequestException('Cannot remove or deactivate the last active HR Admin');
      }
    }

    if (dto.employeeId !== undefined && dto.employeeId !== null) {
      const emp = await this.prisma.employee.findFirst({
        where: { id: dto.employeeId, deletedAt: null },
      });
      if (!emp) throw new NotFoundException('Target employee record not found');
      if (emp.userId && emp.userId !== id) {
        throw new ConflictException('Employee is already linked to another user account');
      }
    }

    const mustInvalidateSession =
      isRoleChanging || (dto.status !== undefined && dto.status !== UserStatus.ACTIVE);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status || mustInvalidateSession) {
        await tx.user.update({
          where: { id },
          data: {
            ...(dto.status ? { status: dto.status } : {}),
            ...(mustInvalidateSession ? { tokenVersion: { increment: 1 } } : {}),
          },
        });
      }

      if (mustInvalidateSession) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      if (nextRoleId) {
        await tx.userRole.upsert({
          where: { userId: id },
          update: { roleId: nextRoleId, assignedAt: new Date() },
          create: { userId: id, roleId: nextRoleId },
        });
      }

      if (dto.employeeId !== undefined) {
        if (existing.employee && existing.employee.id !== dto.employeeId) {
          await tx.employee.update({
            where: { id: existing.employee.id },
            data: { userId: null },
          });
        }
        if (dto.employeeId) {
          await tx.employee.update({
            where: { id: dto.employeeId },
            data: { userId: id },
          });
        }
      }

      return tx.user.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          email: true,
          status: true,
          mustChangePassword: true,
          lastLoginAt: true,
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          userRole: { include: { role: { select: { id: true, code: true, name: true } } } },
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: isRoleChanging
        ? 'USER_ROLE_CHANGED'
        : isStatusChanging && dto.status !== UserStatus.ACTIVE
          ? 'USER_DEACTIVATED'
          : 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      beforeData: {
        status: existing.status,
        roleCode: existing.userRole?.role.code ?? null,
      },
      afterData: {
        status: updated.status,
        roleCode: updated.userRole?.role.code ?? null,
        sessionInvalidated: mustInvalidateSession,
      },
    });

    return serializeUser(updated);
  }

  async adminResetPassword(id: string, dto: AdminResetPasswordDto, actor: AuthUserContext) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'USER_PASSWORD_RESET_BY_ADMIN',
      entityType: 'User',
      entityId: id,
      afterData: { email: existing.email, mustChangePassword: true },
    });

    return { reset: true };
  }

  async getActivity(id: string) {
    const existing = await this.prisma.user.findUnique({ where: { id }, select: { id: true, email: true } });
    if (!existing) throw new NotFoundException('User not found');

    return this.prisma.auditLog.findMany({
      where: {
        OR: [
          { actorUserId: id },
          { entityType: 'User', entityId: id },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }
}

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions({ module: 'users', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List user accounts' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.usersService.findAll(query);
  }

  @Post()
  @RequirePermissions({ module: 'users', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create user account with one of the 4 predefined roles' })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthUserContext) {
    return this.usersService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'users', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update user status, employee link, or primary role' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.usersService.update(id, dto, actor);
  }

  @Post(':id/reset-password')
  @RequirePermissions({ module: 'users', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Force password reset and revoke sessions for a user' })
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.usersService.adminResetPassword(id, dto, actor);
  }

  @Get(':id/activity')
  @RequirePermissions({ module: 'users', action: PermissionAction.READ })
  @ApiOperation({ summary: 'View account security & audit activity' })
  activity(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.getActivity(id);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
