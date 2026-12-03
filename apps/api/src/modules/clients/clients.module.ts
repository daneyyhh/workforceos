import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  ClientProjectStatus,
  ClientStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isFinanceUser,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export class ClientQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ClientStatus })
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;
}

export class CreateClientDto {
  @ApiPropertyOptional({ description: 'Auto-generated as CLT-XXXX if omitted' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  industry?: string;

  @ApiProperty()
  @IsString()
  contactPerson: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  panNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ default: 'India' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  contractStartDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  contractEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  monthlyRetainer?: string;

  @ApiPropertyOptional({ enum: ClientStatus, default: ClientStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateClientDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  panNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  contractStartDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  contractEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  monthlyRetainer?: string;

  @ApiPropertyOptional({ enum: ClientStatus })
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateClientProjectDto {
  @ApiPropertyOptional({ description: 'Auto-generated as PRJ-XXXX if omitted' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: 'RETAINER' })
  @IsOptional()
  @IsString()
  billingType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  budgetAmount?: string;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: ClientProjectStatus, default: ClientProjectStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ClientProjectStatus)
  status?: ClientProjectStatus;
}

export class UpdateClientProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  budgetAmount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: ClientProjectStatus })
  @IsOptional()
  @IsEnum(ClientProjectStatus)
  status?: ClientProjectStatus;
}

export class CreateClientAssignmentDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  projectId?: string;

  @ApiProperty()
  @IsString()
  roleTitle: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  allocationPercent = 100;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateClientAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roleTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  allocationPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private canViewBilling(actor: AuthUserContext): boolean {
    return isHrAdmin(actor) || isFinanceUser(actor);
  }

  private sanitizeClient<T extends Record<string, any>>(row: T, actor: AuthUserContext): T {
    if (this.canViewBilling(actor)) return row;
    const copy: Record<string, any> = { ...row };
    copy.monthlyRetainer = null;
    copy.gstNumber = null;
    copy.panNumber = null;
    copy.billingAddress = null;
    if (Array.isArray(copy.projects)) {
      copy.projects = copy.projects.map((p: Record<string, any>) => ({ ...p, budgetAmount: null }));
    }
    return copy as T;
  }

  private async nextClientCode(tx: Prisma.TransactionClient | PrismaService = this.prisma): Promise<string> {
    const clients = await tx.client.findMany({ select: { code: true } });
    let maxNum = 0;
    for (const c of clients) {
      const m = /^CLT-(\d+)$/i.exec(c.code);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    return `CLT-${String(maxNum + 1).padStart(4, '0')}`;
  }

  private async nextProjectCode(tx: Prisma.TransactionClient | PrismaService = this.prisma): Promise<string> {
    const projects = await tx.clientProject.findMany({ select: { code: true } });
    let maxNum = 0;
    for (const p of projects) {
      const m = /^PRJ-(\d+)$/i.exec(p.code);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    return `PRJ-${String(maxNum + 1).padStart(4, '0')}`;
  }

  async findAll(query: ClientQueryDto, actor: AuthUserContext) {
    const readScope = hasPermission(actor, 'clients', PermissionAction.READ);
    if (!readScope) throw new ForbiddenException('Not authorized to access clients');

    const visibleEmployeeIds =
      readScope === PermissionScope.ALL
        ? null
        : await this.scopeService.resolveVisibleEmployeeIds(actor, 'clients', PermissionAction.READ);

    const where: Prisma.ClientWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(visibleEmployeeIds !== null
        ? {
            OR: [
              { assignments: { some: { employeeId: { in: visibleEmployeeIds }, isActive: true } } },
              ...(actor.departmentId && readScope !== PermissionScope.SELF
                ? [{ projects: { some: { departmentId: actor.departmentId, deletedAt: null } } }]
                : []),
            ],
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
              { contactPerson: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { industry: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const allowedSort = new Set(['code', 'name', 'status', 'createdAt']);
    const sortBy = query.sortBy && allowedSort.has(query.sortBy) ? query.sortBy : 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        include: {
          _count: {
            select: {
              projects: { where: { deletedAt: null } },
              assignments: { where: { isActive: true } },
            },
          },
        },
        orderBy: { [sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.client.count({ where }),
    ]);

    return {
      data: rows.map((r) => this.sanitizeClient(r, actor)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async findOne(id: string, actor: AuthUserContext) {
    const readScope = hasPermission(actor, 'clients', PermissionAction.READ);
    if (!readScope) throw new ForbiddenException('Not authorized to view client details');

    const client = await this.prisma.client.findFirst({
      where: { id, deletedAt: null },
      include: {
        projects: {
          where: { deletedAt: null },
          include: { department: { select: { id: true, code: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        assignments: {
          include: {
            project: { select: { id: true, code: true, name: true } },
            employee: {
              select: {
                id: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                workEmail: true,
                department: { select: { id: true, name: true } },
                designation: { select: { title: true } },
              },
            },
          },
          orderBy: [{ isActive: 'desc' }, { startDate: 'desc' }],
        },
      },
    });
    if (!client) throw new NotFoundException('Client not found');

    if (readScope !== PermissionScope.ALL) {
      const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
        actor,
        'clients',
        PermissionAction.READ,
      );
      const hasAssignedVisible =
        visibleIds === null ||
        client.assignments.some((a) => visibleIds.includes(a.employeeId));
      const hasDeptProject =
        readScope !== PermissionScope.SELF &&
        Boolean(actor.departmentId) &&
        client.projects.some((p) => p.departmentId === actor.departmentId);
      if (!hasAssignedVisible && !hasDeptProject) {
        throw new ForbiddenException('You are not authorized to view this client');
      }
    }

    return this.sanitizeClient(client, actor);
  }

  async create(dto: CreateClientDto, actor: AuthUserContext) {
    const created = await this.prisma.$transaction(async (tx) => {
      const code = dto.code?.trim()
        ? dto.code.trim().toUpperCase()
        : await this.nextClientCode(tx);
      const existing = await tx.client.findUnique({ where: { code } });
      if (existing) throw new ConflictException(`Client code ${code} is already in use`);

      return tx.client.create({
        data: {
          code,
          name: dto.name.trim(),
          industry: dto.industry?.trim() || null,
          contactPerson: dto.contactPerson.trim(),
          email: dto.email.trim().toLowerCase(),
          phone: dto.phone?.trim() || null,
          gstNumber: dto.gstNumber?.trim().toUpperCase() || null,
          panNumber: dto.panNumber?.trim().toUpperCase() || null,
          billingAddress: dto.billingAddress?.trim() || null,
          city: dto.city?.trim() || null,
          state: dto.state?.trim() || null,
          country: dto.country?.trim() || 'India',
          postalCode: dto.postalCode?.trim() || null,
          contractStartDate: dto.contractStartDate ? new Date(dto.contractStartDate) : null,
          contractEndDate: dto.contractEndDate ? new Date(dto.contractEndDate) : null,
          monthlyRetainer: dto.monthlyRetainer
            ? new Prisma.Decimal(Number(dto.monthlyRetainer).toFixed(2))
            : null,
          status: dto.status ?? ClientStatus.ACTIVE,
          notes: dto.notes?.trim() || null,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_CREATED',
      entityType: 'Client',
      entityId: created.id,
      afterData: created,
    });

    return created;
  }

  async update(id: string, dto: UpdateClientDto, actor: AuthUserContext) {
    const existing = await this.prisma.client.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Client not found');

    const updated = await this.prisma.client.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.industry !== undefined ? { industry: dto.industry?.trim() || null } : {}),
        ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.gstNumber !== undefined ? { gstNumber: dto.gstNumber?.trim().toUpperCase() || null } : {}),
        ...(dto.panNumber !== undefined ? { panNumber: dto.panNumber?.trim().toUpperCase() || null } : {}),
        ...(dto.billingAddress !== undefined ? { billingAddress: dto.billingAddress?.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
        ...(dto.country !== undefined ? { country: dto.country?.trim() || 'India' } : {}),
        ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode?.trim() || null } : {}),
        ...(dto.contractStartDate !== undefined
          ? { contractStartDate: dto.contractStartDate ? new Date(dto.contractStartDate) : null }
          : {}),
        ...(dto.contractEndDate !== undefined
          ? { contractEndDate: dto.contractEndDate ? new Date(dto.contractEndDate) : null }
          : {}),
        ...(dto.monthlyRetainer !== undefined
          ? {
              monthlyRetainer: dto.monthlyRetainer
                ? new Prisma.Decimal(Number(dto.monthlyRetainer).toFixed(2))
                : null,
            }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_UPDATED',
      entityType: 'Client',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async softDelete(id: string, actor: AuthUserContext) {
    const existing = await this.prisma.client.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Client not found');

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.clientAssignment.updateMany({
        where: { clientId: id, isActive: true },
        data: { isActive: false, endDate: now },
      });
      await tx.client.update({
        where: { id },
        data: { status: ClientStatus.INACTIVE, deletedAt: now },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_ARCHIVED',
      entityType: 'Client',
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: ClientStatus.INACTIVE, deletedAt: now.toISOString() },
    });

    return { archived: true, id };
  }

  async createProject(clientId: string, dto: CreateClientProjectDto, actor: AuthUserContext) {
    const client = await this.prisma.client.findFirst({ where: { id: clientId, deletedAt: null } });
    if (!client) throw new NotFoundException('Client not found');
    if (dto.departmentId) {
      const dept = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, deletedAt: null },
      });
      if (!dept) throw new NotFoundException('Department not found');
    }

    const project = await this.prisma.$transaction(async (tx) => {
      const code = dto.code?.trim()
        ? dto.code.trim().toUpperCase()
        : await this.nextProjectCode(tx);
      const dup = await tx.clientProject.findUnique({ where: { code } });
      if (dup) throw new ConflictException(`Project code ${code} is already in use`);

      return tx.clientProject.create({
        data: {
          clientId,
          departmentId: dto.departmentId ?? null,
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          billingType: dto.billingType || 'RETAINER',
          budgetAmount: dto.budgetAmount
            ? new Prisma.Decimal(Number(dto.budgetAmount).toFixed(2))
            : null,
          startDate: new Date(dto.startDate),
          endDate: dto.endDate ? new Date(dto.endDate) : null,
          status: dto.status ?? ClientProjectStatus.ACTIVE,
        },
        include: { department: true },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_PROJECT_CREATED',
      entityType: 'ClientProject',
      entityId: project.id,
      afterData: project,
    });

    return project;
  }

  async updateProject(projectId: string, dto: UpdateClientProjectDto, actor: AuthUserContext) {
    const existing = await this.prisma.clientProject.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Client project not found');

    const updated = await this.prisma.clientProject.update({
      where: { id: projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.billingType !== undefined ? { billingType: dto.billingType } : {}),
        ...(dto.budgetAmount !== undefined
          ? {
              budgetAmount: dto.budgetAmount
                ? new Prisma.Decimal(Number(dto.budgetAmount).toFixed(2))
                : null,
            }
          : {}),
        ...(dto.endDate !== undefined ? { endDate: dto.endDate ? new Date(dto.endDate) : null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_PROJECT_UPDATED',
      entityType: 'ClientProject',
      entityId: projectId,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async assignEmployee(clientId: string, dto: CreateClientAssignmentDto, actor: AuthUserContext) {
    const [client, emp] = await Promise.all([
      this.prisma.client.findFirst({ where: { id: clientId, deletedAt: null } }),
      this.prisma.employee.findFirst({
        where: { id: dto.employeeId, deletedAt: null },
        select: { id: true, userId: true, firstName: true, lastName: true, employeeCode: true, employmentStatus: true },
      }),
    ]);
    if (!client) throw new NotFoundException('Client not found');
    if (!emp) throw new NotFoundException('Employee not found');
    if (['INACTIVE', 'RESIGNED', 'TERMINATED'].includes(emp.employmentStatus)) {
      throw new BadRequestException('Cannot assign an inactive or exited employee to a client engagement');
    }

    if (dto.projectId) {
      const proj = await this.prisma.clientProject.findFirst({
        where: { id: dto.projectId, clientId, deletedAt: null },
      });
      if (!proj) throw new NotFoundException('Project does not belong to this client');
    }

    const assignment = await this.prisma.clientAssignment.create({
      data: {
        clientId,
        projectId: dto.projectId ?? null,
        employeeId: dto.employeeId,
        roleTitle: dto.roleTitle.trim(),
        allocationPercent: dto.allocationPercent ?? 100,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        isActive: true,
        notes: dto.notes?.trim() || null,
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        employee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_EMPLOYEE_ASSIGNED',
      entityType: 'ClientAssignment',
      entityId: assignment.id,
      afterData: assignment,
    });

    if (emp.userId && this.notifications) {
      await this.notifications.notify({
        userId: emp.userId,
        category: 'CLIENT_ASSIGNMENT',
        title: `Assigned to client engagement: ${client.name}`,
        message: `You have been assigned to ${client.name} as ${assignment.roleTitle} (${assignment.allocationPercent}% allocation).`,
        actionUrl: `/clients/${client.id}`,
        dedupeKey: `client-assign:${assignment.id}`,
      });
    }

    return assignment;
  }

  async updateAssignment(assignmentId: string, dto: UpdateClientAssignmentDto, actor: AuthUserContext) {
    const existing = await this.prisma.clientAssignment.findUnique({ where: { id: assignmentId } });
    if (!existing) throw new NotFoundException('Client assignment not found');

    const updated = await this.prisma.clientAssignment.update({
      where: { id: assignmentId },
      data: {
        ...(dto.roleTitle !== undefined ? { roleTitle: dto.roleTitle.trim() } : {}),
        ...(dto.allocationPercent !== undefined ? { allocationPercent: dto.allocationPercent } : {}),
        ...(dto.endDate !== undefined ? { endDate: dto.endDate ? new Date(dto.endDate) : null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CLIENT_ASSIGNMENT_UPDATED',
      entityType: 'ClientAssignment',
      entityId: assignmentId,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }
}

@ApiTags('Clients')
@ApiBearerAuth()
@Controller('clients')
export class ClientsController {
  constructor(private readonly service: ClientsService) {}

  @Get()
  @RequirePermissions({ module: 'clients', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List clients strictly separated from employee records' })
  findAll(@Query() query: ClientQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Get(':id')
  @RequirePermissions({ module: 'clients', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get client profile, projects, and assigned employees' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.findOne(id, actor);
  }

  @Post()
  @RequirePermissions({ module: 'clients', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register a new enterprise client' })
  create(@Body() dto: CreateClientDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'clients', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update client profile and contract details' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClientDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'clients', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Archive a client and close active assignments safely' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.softDelete(id, actor);
  }

  @Post(':id/projects')
  @RequirePermissions({ module: 'clients', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a project under a client' })
  createProject(
    @Param('id', ParseUUIDPipe) clientId: string,
    @Body() dto: CreateClientProjectDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.createProject(clientId, dto, actor);
  }

  @Patch('projects/:projectId')
  @RequirePermissions({ module: 'clients', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update a client project' })
  updateProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateClientProjectDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateProject(projectId, dto, actor);
  }

  @Post(':id/assignments')
  @RequirePermissions({ module: 'clients', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Assign an employee to a client or project' })
  assignEmployee(
    @Param('id', ParseUUIDPipe) clientId: string,
    @Body() dto: CreateClientAssignmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.assignEmployee(clientId, dto, actor);
  }

  @Patch('assignments/:assignmentId')
  @RequirePermissions({ module: 'clients', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update an employee client assignment' })
  updateAssignment(
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: UpdateClientAssignmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateAssignment(assignmentId, dto, actor);
  }
}

@Module({
  controllers: [ClientsController],
  providers: [ClientsService],
  exports: [ClientsService],
})
export class ClientsModule {}
