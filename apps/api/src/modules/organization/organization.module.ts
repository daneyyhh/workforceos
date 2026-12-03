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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { PermissionAction } from '@prisma/client';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateTeamDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsUUID('4')
  departmentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  leadId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateTeamDto {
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
  @IsUUID('4')
  leadId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  memberIds?: string[];
}

export class AssignReportingManagerDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  reportingManagerId?: string | null;
}

export interface OrgNode {
  id: string;
  employeeCode: string;
  name: string;
  workEmail: string;
  designation: string;
  department: string;
  employmentStatus: string;
  children: OrgNode[];
}

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getCompanyOverview() {
    const [company, departments, teams, totalEmployees] = await Promise.all([
      this.prisma.companySetting.findFirst(),
      this.prisma.department.findMany({
        where: { deletedAt: null, isActive: true },
        include: {
          headEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          _count: { select: { employees: { where: { deletedAt: null } }, teams: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.team.findMany({
        where: { isActive: true },
        include: {
          department: { select: { id: true, name: true } },
          lead: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          _count: { select: { members: { where: { deletedAt: null } } } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.employee.count({ where: { deletedAt: null } }),
    ]);

    return { company, departments, teams, totalEmployees };
  }

  async getOrgChart(): Promise<OrgNode[]> {
    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        employmentStatus: { in: ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'] },
      },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        workEmail: true,
        employmentStatus: true,
        reportingManagerId: true,
        department: { select: { name: true } },
        designation: { select: { title: true } },
      },
      orderBy: { employeeCode: 'asc' },
    });

    const nodeMap = new Map<string, OrgNode>();
    for (const emp of employees) {
      nodeMap.set(emp.id, {
        id: emp.id,
        employeeCode: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`,
        workEmail: emp.workEmail,
        designation: emp.designation.title,
        department: emp.department.name,
        employmentStatus: emp.employmentStatus,
        children: [],
      });
    }

    const roots: OrgNode[] = [];
    for (const emp of employees) {
      const node = nodeMap.get(emp.id)!;
      if (emp.reportingManagerId && nodeMap.has(emp.reportingManagerId)) {
        nodeMap.get(emp.reportingManagerId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  async validateNoReportingCycle(employeeId: string, newManagerId: string | null | undefined) {
    if (!newManagerId) return;
    if (newManagerId === employeeId) {
      throw new BadRequestException('An employee cannot report to themselves');
    }

    let cursor: string | null = newManagerId;
    const seen = new Set<string>([employeeId]);
    while (cursor) {
      if (seen.has(cursor)) {
        throw new BadRequestException('Circular reporting relationship is not permitted');
      }
      seen.add(cursor);
      const mgr: { reportingManagerId: string | null } | null =
        await this.prisma.employee.findUnique({
          where: { id: cursor },
          select: { reportingManagerId: true },
        });
      if (!mgr) {
        throw new NotFoundException('Specified reporting manager was not found');
      }
      cursor = mgr.reportingManagerId;
    }
  }

  async assignManager(dto: AssignReportingManagerDto, actor: AuthUserContext) {
    const emp = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, deletedAt: null },
    });
    if (!emp) throw new NotFoundException('Employee not found');

    await this.validateNoReportingCycle(dto.employeeId, dto.reportingManagerId);

    const updated = await this.prisma.employee.update({
      where: { id: dto.employeeId },
      data: { reportingManagerId: dto.reportingManagerId || null },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        reportingManagerId: true,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_MANAGER_ASSIGNED',
      entityType: 'Employee',
      entityId: dto.employeeId,
      beforeData: { reportingManagerId: emp.reportingManagerId },
      afterData: { reportingManagerId: updated.reportingManagerId },
    });

    return updated;
  }

  listTeams() {
    return this.prisma.team.findMany({
      include: {
        department: { select: { id: true, name: true, code: true } },
        lead: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        members: {
          where: { deletedAt: null },
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createTeam(dto: CreateTeamDto, actor: AuthUserContext) {
    const created = await this.prisma.team.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        departmentId: dto.departmentId,
        leadId: dto.leadId || null,
        description: dto.description,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'TEAM_CREATED',
      entityType: 'Team',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async updateTeam(id: string, dto: UpdateTeamDto, actor: AuthUserContext) {
    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const team = await tx.team.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
          ...(dto.leadId !== undefined ? { leadId: dto.leadId || null } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });
      if (dto.memberIds) {
        await tx.employee.updateMany({ where: { teamId: id }, data: { teamId: null } });
        if (dto.memberIds.length > 0) {
          await tx.employee.updateMany({
            where: { id: { in: dto.memberIds }, deletedAt: null },
            data: { teamId: id },
          });
        }
      }
      return team;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'TEAM_UPDATED',
      entityType: 'Team',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async deleteTeam(id: string, actor: AuthUserContext) {
    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found');
    const members = await this.prisma.employee.count({ where: { teamId: id, deletedAt: null } });
    if (members > 0) {
      throw new BadRequestException('Unassign all team members before deleting the team');
    }
    await this.prisma.team.delete({ where: { id } });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'TEAM_DELETED',
      entityType: 'Team',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }
}

@ApiTags('Organization & Teams')
@ApiBearerAuth()
@Controller('organization')
export class OrganizationController {
  constructor(private readonly service: OrganizationService) {}

  @Get()
  @RequirePermissions({ module: 'organization', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get organization summary, company profile, departments, and teams' })
  getOverview() {
    return this.service.getCompanyOverview();
  }

  @Get('chart')
  @RequirePermissions({ module: 'organization', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get interactive reporting hierarchy tree' })
  getChart() {
    return this.service.getOrgChart();
  }

  @Post('assign-manager')
  @RequirePermissions({ module: 'organization', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Assign reporting manager with circular hierarchy prevention' })
  assignManager(@Body() dto: AssignReportingManagerDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.assignManager(dto, actor);
  }

  @Get('teams')
  @RequirePermissions({ module: 'organization', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List teams and members' })
  listTeams() {
    return this.service.listTeams();
  }

  @Post('teams')
  @RequirePermissions({ module: 'organization', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create team' })
  createTeam(@Body() dto: CreateTeamDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createTeam(dto, actor);
  }

  @Patch('teams/:id')
  @RequirePermissions({ module: 'organization', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update team or allocate members' })
  updateTeam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeamDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateTeam(id, dto, actor);
  }

  @Delete('teams/:id')
  @RequirePermissions({ module: 'organization', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Delete empty team' })
  deleteTeam(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.deleteTeam(id, actor);
  }
}

@Module({
  controllers: [OrganizationController],
  providers: [OrganizationService],
  exports: [OrganizationService],
})
export class OrganizationModule {}
