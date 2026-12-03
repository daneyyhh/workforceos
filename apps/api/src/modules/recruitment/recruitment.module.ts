import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
import {
  CandidateStage,
  EmploymentType,
  InterviewStatus,
  JobOpeningStatus,
  OfferStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  AuthUserContext,
  CurrentUser,
  RequirePermissions,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateJobOpeningDto {
  @ApiPropertyOptional({ description: 'Auto-generated if omitted' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsUUID('4')
  departmentId: string;

  @ApiProperty()
  @IsUUID('4')
  designationId: string;

  @ApiPropertyOptional({ enum: EmploymentType, default: EmploymentType.FULL_TIME })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType: EmploymentType = EmploymentType.FULL_TIME;

  @ApiProperty({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  openPositions = 1;

  @ApiProperty()
  @IsString()
  location: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  salaryRangeMin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  salaryRangeMax?: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  requirements: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  qualifications?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  experienceMinYrs?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  experienceMaxYrs?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  applicationDeadline?: string;

  @ApiPropertyOptional({ enum: JobOpeningStatus, default: JobOpeningStatus.OPEN })
  @IsOptional()
  @IsEnum(JobOpeningStatus)
  status?: JobOpeningStatus;
}

export class UpdateJobOpeningDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  designationId?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  openPositions?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  salaryRangeMin?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  salaryRangeMax?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  requirements?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  qualifications?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  experienceMinYrs?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  experienceMaxYrs?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  applicationDeadline?: string | null;

  @ApiPropertyOptional({ enum: JobOpeningStatus })
  @IsOptional()
  @IsEnum(JobOpeningStatus)
  status?: JobOpeningStatus;
}

export class JobQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: JobOpeningStatus })
  @IsOptional()
  @IsEnum(JobOpeningStatus)
  status?: JobOpeningStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  includeArchived?: string;
}

@Injectable()
export class RecruitmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private resolveDepartmentScope(actor: AuthUserContext, action: PermissionAction): string | null {
    const scope = hasPermission(actor, 'recruitment', action);
    if (!scope) {
      throw new ForbiddenException(`Missing permission recruitment:${action}`);
    }
    if (scope === PermissionScope.ALL) return null;
    if (scope === PermissionScope.DEPARTMENT) {
      if (!actor.departmentId) {
        throw new ForbiddenException('Department context missing for scoped recruitment access');
      }
      return actor.departmentId;
    }
    throw new ForbiddenException('Insufficient scope for recruitment access');
  }

  private assertJobVisible(jobDepartmentId: string, actor: AuthUserContext, action: PermissionAction) {
    const scopedDept = this.resolveDepartmentScope(actor, action);
    if (scopedDept && jobDepartmentId !== scopedDept) {
      throw new ForbiddenException('You are not authorized to access job openings outside your department');
    }
  }

  private async generateNextJobCode(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JOB-${year}-`;
    const existing = await this.prisma.jobOpening.findMany({
      where: { code: { startsWith: prefix } },
      select: { code: true },
    });
    let maxNum = 0;
    for (const row of existing) {
      const m = /^JOB-\d{4}-(\d+)$/.exec(row.code);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
  }

  async findAllJobs(query: JobQueryDto, actor: AuthUserContext) {
    const scopedDept = this.resolveDepartmentScope(actor, PermissionAction.READ);
    const includeArchived =
      query.includeArchived === 'true' || query.status === JobOpeningStatus.ARCHIVED;

    const where: Prisma.JobOpeningWhereInput = {
      deletedAt: includeArchived ? undefined : null,
      ...(scopedDept
        ? { departmentId: scopedDept }
        : query.departmentId
          ? { departmentId: query.departmentId }
          : {}),
      ...(query.status
        ? { status: query.status }
        : includeArchived
          ? {}
          : { status: { not: JobOpeningStatus.ARCHIVED } }),
      ...(query.employmentType ? { employmentType: query.employmentType } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { location: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const allowedSort = new Set([
      'createdAt',
      'title',
      'code',
      'openPositions',
      'applicationDeadline',
      'status',
    ]);
    const sortBy = query.sortBy && allowedSort.has(query.sortBy) ? query.sortBy : 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.jobOpening.findMany({
        where,
        include: {
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          _count: { select: { candidates: true, applications: true, interviews: true, offers: true } },
        },
        orderBy: { [sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.jobOpening.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async findOneJob(id: string, actor: AuthUserContext) {
    const job = await this.prisma.jobOpening.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, code: true, name: true } },
        designation: { select: { id: true, code: true, title: true } },
        _count: { select: { candidates: true, applications: true, interviews: true, offers: true } },
        applications: {
          include: {
            candidate: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                currentCompany: true,
                totalExperienceYrs: true,
                expectedCtc: true,
                skills: true,
                resumeFileName: true,
                isArchived: true,
              },
            },
          },
          orderBy: { stageUpdatedAt: 'desc' },
        },
        interviews: {
          include: {
            candidate: { select: { id: true, firstName: true, lastName: true } },
            panelists: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } },
          },
          orderBy: { scheduledAt: 'desc' },
          take: 20,
        },
        offers: {
          include: { candidate: { select: { id: true, firstName: true, lastName: true } } },
          orderBy: { createdAt: 'desc' },
        },
        activities: {
          include: { actor: { select: { id: true, email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
      },
    });
    if (!job) throw new NotFoundException('Job opening not found');
    this.assertJobVisible(job.departmentId, actor, PermissionAction.READ);
    return job;
  }

  async getPipelineSummary(actor: AuthUserContext) {
    const scopedDept = this.resolveDepartmentScope(actor, PermissionAction.READ);
    const jobWhere: Prisma.JobOpeningWhereInput = {
      deletedAt: null,
      ...(scopedDept ? { departmentId: scopedDept } : {}),
    };
    const candWhere: Prisma.CandidateWhereInput = {
      deletedAt: null,
      isArchived: false,
      ...(scopedDept ? { jobOpening: { departmentId: scopedDept } } : {}),
    };
    const appWhere: Prisma.CandidateApplicationWhereInput = {
      candidate: { deletedAt: null, isArchived: false },
      ...(scopedDept ? { jobOpening: { departmentId: scopedDept } } : {}),
    };
    const interviewWhere: Prisma.InterviewWhereInput = scopedDept
      ? { jobOpening: { departmentId: scopedDept } }
      : {};
    const offerWhere: Prisma.OfferWhereInput = scopedDept
      ? { jobOpening: { departmentId: scopedDept } }
      : {};

    const [
      jobsByStatus,
      candidatesByStage,
      totalCandidates,
      activeJobOpenings,
      applicationsReceived,
      candidatesShortlisted,
      interviewsScheduled,
      offersSent,
      candidatesHired,
      recentActivities,
      upcomingInterviews,
    ] = await Promise.all([
      this.prisma.jobOpening.groupBy({ by: ['status'], where: jobWhere, _count: { id: true } }),
      this.prisma.candidate.groupBy({ by: ['stage'], where: candWhere, _count: { id: true } }),
      this.prisma.candidate.count({ where: candWhere }),
      this.prisma.jobOpening.count({ where: { ...jobWhere, status: JobOpeningStatus.OPEN } }),
      this.prisma.candidateApplication.count({ where: appWhere }),
      this.prisma.candidateApplication.count({
        where: { ...appWhere, stage: CandidateStage.SHORTLISTED },
      }),
      this.prisma.interview.count({
        where: { ...interviewWhere, status: InterviewStatus.SCHEDULED },
      }),
      this.prisma.offer.count({
        where: { ...offerWhere, status: { in: [OfferStatus.SENT, OfferStatus.ACCEPTED] } },
      }),
      this.prisma.candidateApplication.count({
        where: { ...appWhere, stage: CandidateStage.HIRED },
      }),
      this.prisma.recruitmentActivity.findMany({
        where: scopedDept ? { jobOpening: { departmentId: scopedDept } } : {},
        include: {
          actor: { select: { id: true, email: true } },
          candidate: { select: { id: true, firstName: true, lastName: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
      this.prisma.interview.findMany({
        where: { ...interviewWhere, status: InterviewStatus.SCHEDULED, scheduledAt: { gte: new Date() } },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 5,
      }),
    ]);

    const denominator = applicationsReceived || totalCandidates;
    const conversionRate =
      denominator > 0 ? Math.round((candidatesHired / denominator) * 1000) / 10 : 0;

    return {
      totalCandidates,
      activeJobOpenings,
      applicationsReceived,
      candidatesShortlisted,
      interviewsScheduled,
      offersSent,
      candidatesHired,
      conversionRate,
      jobsByStatus,
      candidatesByStage,
      recentActivities,
      upcomingInterviews,
    };
  }

  async createJob(dto: CreateJobOpeningDto, actor: AuthUserContext) {
    const scopedDept = this.resolveDepartmentScope(actor, PermissionAction.CREATE);
    if (scopedDept && dto.departmentId !== scopedDept) {
      throw new ForbiddenException('You can only submit hiring requests for your own department');
    }

    if (
      dto.salaryRangeMin !== undefined &&
      dto.salaryRangeMax !== undefined &&
      Number(dto.salaryRangeMax) < Number(dto.salaryRangeMin)
    ) {
      throw new BadRequestException('Maximum salary range must be greater than or equal to minimum salary');
    }
    if (
      dto.experienceMinYrs !== undefined &&
      dto.experienceMaxYrs !== undefined &&
      Number(dto.experienceMaxYrs) < Number(dto.experienceMinYrs)
    ) {
      throw new BadRequestException('Maximum experience must be greater than or equal to minimum experience');
    }

    const [dept, desig] = await Promise.all([
      this.prisma.department.findFirst({ where: { id: dto.departmentId, deletedAt: null } }),
      this.prisma.designation.findFirst({ where: { id: dto.designationId, deletedAt: null } }),
    ]);
    if (!dept) throw new BadRequestException('Selected department not found');
    if (!desig) throw new BadRequestException('Selected designation not found');

    const code = dto.code?.trim() ? dto.code.trim().toUpperCase() : await this.generateNextJobCode();
    const status = scopedDept ? JobOpeningStatus.DRAFT : (dto.status ?? JobOpeningStatus.OPEN);

    const job = await this.prisma.$transaction(async (tx) => {
      const created = await tx.jobOpening.create({
        data: {
          code,
          title: dto.title.trim(),
          departmentId: dto.departmentId,
          designationId: dto.designationId,
          employmentType: dto.employmentType ?? EmploymentType.FULL_TIME,
          openPositions: dto.openPositions ?? 1,
          location: dto.location.trim(),
          salaryRangeMin: dto.salaryRangeMin ? new Prisma.Decimal(dto.salaryRangeMin) : null,
          salaryRangeMax: dto.salaryRangeMax ? new Prisma.Decimal(dto.salaryRangeMax) : null,
          description: dto.description.trim(),
          requirements: dto.requirements.trim(),
          qualifications: dto.qualifications?.trim() || null,
          skills: (dto.skills ?? []).map((s) => s.trim()).filter(Boolean),
          experienceMinYrs: dto.experienceMinYrs ? new Prisma.Decimal(dto.experienceMinYrs) : null,
          experienceMaxYrs: dto.experienceMaxYrs ? new Prisma.Decimal(dto.experienceMaxYrs) : null,
          applicationDeadline: dto.applicationDeadline ? new Date(dto.applicationDeadline) : null,
          status,
          publishedAt: status === JobOpeningStatus.OPEN ? new Date() : null,
          createdById: actor.userId,
        },
        include: { department: true, designation: true },
      });

      await tx.recruitmentActivity.create({
        data: {
          jobOpeningId: created.id,
          activityType: 'JOB_CREATED',
          title: `Job opening ${created.code} created`,
          description: `${created.title} (${created.status}) in ${created.department.name}`,
          actorUserId: actor.userId,
        },
      });

      return created;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'JOB_OPENING_CREATED',
      entityType: 'JobOpening',
      entityId: job.id,
      afterData: job,
    });
    return job;
  }

  async updateJob(id: string, dto: UpdateJobOpeningDto, actor: AuthUserContext) {
    const existing = await this.prisma.jobOpening.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job opening not found');
    this.assertJobVisible(existing.departmentId, actor, PermissionAction.UPDATE);

    const nextMinSal = dto.salaryRangeMin !== undefined ? dto.salaryRangeMin : existing.salaryRangeMin?.toString();
    const nextMaxSal = dto.salaryRangeMax !== undefined ? dto.salaryRangeMax : existing.salaryRangeMax?.toString();
    if (nextMinSal && nextMaxSal && Number(nextMaxSal) < Number(nextMinSal)) {
      throw new BadRequestException('Maximum salary range must be greater than or equal to minimum salary');
    }

    const nextMinExp = dto.experienceMinYrs !== undefined ? dto.experienceMinYrs : existing.experienceMinYrs?.toString();
    const nextMaxExp = dto.experienceMaxYrs !== undefined ? dto.experienceMaxYrs : existing.experienceMaxYrs?.toString();
    if (nextMinExp && nextMaxExp && Number(nextMaxExp) < Number(nextMinExp)) {
      throw new BadRequestException('Maximum experience must be greater than or equal to minimum experience');
    }

    const data: Prisma.JobOpeningUpdateInput = {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.departmentId !== undefined ? { department: { connect: { id: dto.departmentId } } } : {}),
      ...(dto.designationId !== undefined ? { designation: { connect: { id: dto.designationId } } } : {}),
      ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
      ...(dto.openPositions !== undefined ? { openPositions: dto.openPositions } : {}),
      ...(dto.location !== undefined ? { location: dto.location.trim() } : {}),
      ...(dto.salaryRangeMin !== undefined
        ? { salaryRangeMin: dto.salaryRangeMin ? new Prisma.Decimal(dto.salaryRangeMin) : null }
        : {}),
      ...(dto.salaryRangeMax !== undefined
        ? { salaryRangeMax: dto.salaryRangeMax ? new Prisma.Decimal(dto.salaryRangeMax) : null }
        : {}),
      ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
      ...(dto.requirements !== undefined ? { requirements: dto.requirements.trim() } : {}),
      ...(dto.qualifications !== undefined ? { qualifications: dto.qualifications?.trim() || null } : {}),
      ...(dto.skills !== undefined ? { skills: dto.skills.map((s) => s.trim()).filter(Boolean) } : {}),
      ...(dto.experienceMinYrs !== undefined
        ? { experienceMinYrs: dto.experienceMinYrs ? new Prisma.Decimal(dto.experienceMinYrs) : null }
        : {}),
      ...(dto.experienceMaxYrs !== undefined
        ? { experienceMaxYrs: dto.experienceMaxYrs ? new Prisma.Decimal(dto.experienceMaxYrs) : null }
        : {}),
      ...(dto.applicationDeadline !== undefined
        ? { applicationDeadline: dto.applicationDeadline ? new Date(dto.applicationDeadline) : null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.status === JobOpeningStatus.OPEN && !existing.publishedAt ? { publishedAt: new Date() } : {}),
      ...(dto.status === JobOpeningStatus.OPEN ? { closedAt: null, archivedAt: null, deletedAt: null } : {}),
      ...(dto.status === JobOpeningStatus.CLOSED ? { closedAt: new Date() } : {}),
      ...(dto.status === JobOpeningStatus.ARCHIVED ? { archivedAt: new Date(), deletedAt: new Date() } : {}),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.jobOpening.update({
        where: { id },
        data,
        include: { department: true, designation: true },
      });

      await tx.recruitmentActivity.create({
        data: {
          jobOpeningId: id,
          activityType: 'JOB_UPDATED',
          title: `Job opening ${row.code} updated`,
          description: dto.status ? `Status set to ${dto.status}` : `Updated job opening details`,
          actorUserId: actor.userId,
        },
      });
      return row;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'JOB_OPENING_UPDATED',
      entityType: 'JobOpening',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async deleteOrArchiveJob(id: string, actor: AuthUserContext, permanent = false) {
    const existing = await this.prisma.jobOpening.findUnique({
      where: { id },
      include: { _count: { select: { candidates: true, applications: true, interviews: true, offers: true } } },
    });
    if (!existing) throw new NotFoundException('Job opening not found');
    this.assertJobVisible(existing.departmentId, actor, PermissionAction.DELETE);

    const hasLinkedRecords =
      existing._count.candidates > 0 ||
      existing._count.applications > 0 ||
      existing._count.interviews > 0 ||
      existing._count.offers > 0;

    if (permanent && !hasLinkedRecords) {
      await this.prisma.jobOpening.delete({ where: { id } });
      await this.auditLogs.log({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'JOB_OPENING_DELETED',
        entityType: 'JobOpening',
        entityId: id,
        beforeData: existing,
      });
      return { deleted: true, archived: false, id };
    }

    const archived = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.jobOpening.update({
        where: { id },
        data: {
          status: JobOpeningStatus.ARCHIVED,
          archivedAt: new Date(),
          deletedAt: new Date(),
        },
      });
      await tx.recruitmentActivity.create({
        data: {
          jobOpeningId: id,
          activityType: 'JOB_ARCHIVED',
          title: `Job opening ${existing.code} archived`,
          description: hasLinkedRecords
            ? 'Archived safely while preserving candidate and interview history'
            : 'Archived requisition',
          actorUserId: actor.userId,
        },
      });
      return updated;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'JOB_OPENING_ARCHIVED',
      entityType: 'JobOpening',
      entityId: id,
      beforeData: existing,
      afterData: archived,
    });
    return { deleted: false, archived: true, id, status: archived.status };
  }
}

@ApiTags('Recruitment')
@ApiBearerAuth()
@Controller('recruitment')
export class RecruitmentController {
  constructor(private readonly service: RecruitmentService) {}

  @Get('summary')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get recruitment pipeline, KPIs, and activity summary' })
  summary(@CurrentUser() actor: AuthUserContext) {
    return this.service.getPipelineSummary(actor);
  }

  @Get('jobs')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List job openings' })
  listJobs(@Query() query: JobQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAllJobs(query, actor);
  }

  @Get('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get job opening detail with applicants and activity' })
  getJob(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.findOneJob(id, actor);
  }

  @Post('jobs')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a job opening' })
  createJob(@Body() dto: CreateJobOpeningDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createJob(dto, actor);
  }

  @Patch('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update a job opening or change vacancy status' })
  updateJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJobOpeningDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateJob(id, dto, actor);
  }

  @Delete('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Archive or delete a job opening' })
  removeJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permanent') permanent: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.deleteOrArchiveJob(id, actor, permanent === 'true');
  }
}

@Module({
  controllers: [RecruitmentController],
  providers: [RecruitmentService],
  exports: [RecruitmentService],
})
export class RecruitmentModule {}
