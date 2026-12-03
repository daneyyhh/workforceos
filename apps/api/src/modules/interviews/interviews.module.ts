import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Logger,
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
  EmploymentStatus,
  InterviewMode,
  InterviewStatus,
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
import { NotificationsModule } from '../notifications/notifications.module';
import { NotificationsService } from '../notifications/notifications.service';

export class InterviewQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  candidateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;

  @ApiPropertyOptional({ enum: InterviewStatus })
  @IsOptional()
  @IsEnum(InterviewStatus)
  status?: InterviewStatus;
}

export class ScheduleInterviewDto {
  @ApiProperty()
  @IsUUID('4')
  candidateId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  applicationId?: string;

  @ApiProperty()
  @IsString()
  roundName: string;

  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional({ default: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes = 45;

  @ApiPropertyOptional({ enum: InterviewMode, default: InterviewMode.VIDEO })
  @IsOptional()
  @IsEnum(InterviewMode)
  mode: InterviewMode = InterviewMode.VIDEO;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationOrLink?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  panelistEmployeeIds: string[] = [];
}

export class UpdateInterviewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roundName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes?: number;

  @ApiPropertyOptional({ enum: InterviewMode })
  @IsOptional()
  @IsEnum(InterviewMode)
  mode?: InterviewMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationOrLink?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string | null;

  @ApiPropertyOptional({ enum: InterviewStatus })
  @IsOptional()
  @IsEnum(InterviewStatus)
  status?: InterviewStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cancelReason?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  panelistEmployeeIds?: string[];
}

export class SubmitFeedbackDto {
  @ApiPropertyOptional({ enum: InterviewStatus, default: InterviewStatus.COMPLETED })
  @IsOptional()
  @IsEnum(InterviewStatus)
  status?: InterviewStatus;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  technicalScore?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  communicationScore?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  cultureFitScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  feedback?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comments?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recommendation?: string;
}

@Injectable()
export class InterviewsService {
  private readonly logger = new Logger(InterviewsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  private resolveScope(actor: AuthUserContext, action: PermissionAction): { scopedDept: string | null } {
    const scope = hasPermission(actor, 'interviews', action);
    if (!scope) {
      throw new ForbiddenException(`Missing permission interviews:${action}`);
    }
    if (scope === PermissionScope.ALL) return { scopedDept: null };
    if (scope === PermissionScope.DEPARTMENT) {
      if (!actor.departmentId) {
        throw new ForbiddenException('Department context missing for scoped interview access');
      }
      return { scopedDept: actor.departmentId };
    }
    throw new ForbiddenException('Insufficient scope for interview access');
  }

  private assertInterviewAccess(
    interview: { jobOpening?: { departmentId: string } | null; panelists?: Array<{ employeeId: string }> },
    actor: AuthUserContext,
    action: PermissionAction,
  ) {
    const { scopedDept } = this.resolveScope(actor, action);
    if (!scopedDept) return;
    const isDeptMatch = interview.jobOpening?.departmentId === scopedDept;
    const isPanelist = Boolean(
      actor.employeeId && (interview.panelists ?? []).some((p) => p.employeeId === actor.employeeId),
    );
    if (!isDeptMatch && !isPanelist) {
      throw new ForbiddenException('You are not authorized to access interviews outside your department or panel');
    }
  }

  private async validatePanelists(panelistIds: string[]) {
    const unique = Array.from(new Set(panelistIds.filter(Boolean)));
    if (unique.length === 0) return [];
    const employees = await this.prisma.employee.findMany({
      where: {
        id: { in: unique },
        deletedAt: null,
        employmentStatus: {
          in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION, EmploymentStatus.NOTICE_PERIOD],
        },
      },
      select: { id: true, userId: true, firstName: true, lastName: true },
    });
    if (employees.length !== unique.length) {
      throw new BadRequestException('One or more selected interviewers are invalid or inactive');
    }
    return employees;
  }

  private async assertNoScheduleOverlap(params: {
    candidateId: string;
    panelistEmployeeIds: string[];
    scheduledAt: Date;
    durationMinutes: number;
    excludeInterviewId?: string;
  }) {
    const startMs = params.scheduledAt.getTime();
    const endMs = startMs + params.durationMinutes * 60_000;
    const windowStart = new Date(startMs - 12 * 3_600_000);
    const windowEnd = new Date(endMs + 12 * 3_600_000);

    const nearby = await this.prisma.interview.findMany({
      where: {
        status: InterviewStatus.SCHEDULED,
        scheduledAt: { gte: windowStart, lte: windowEnd },
        ...(params.excludeInterviewId ? { id: { not: params.excludeInterviewId } } : {}),
        OR: [
          { candidateId: params.candidateId },
          ...(params.panelistEmployeeIds.length > 0
            ? [{ panelists: { some: { employeeId: { in: params.panelistEmployeeIds } } } }]
            : []),
        ],
      },
      include: {
        candidate: { select: { id: true, firstName: true, lastName: true } },
        panelists: {
          include: { employee: { select: { id: true, firstName: true, lastName: true } } },
        },
      },
    });

    for (const other of nearby) {
      const otherStart = other.scheduledAt.getTime();
      const otherEnd = otherStart + other.durationMinutes * 60_000;
      const overlaps = startMs < otherEnd && endMs > otherStart;
      if (!overlaps) continue;

      if (other.candidateId === params.candidateId) {
        throw new ConflictException(
          `Candidate already has a scheduled interview (${other.roundName}) overlapping this time slot`,
        );
      }
      const busyPanelist = other.panelists.find((p) =>
        params.panelistEmployeeIds.includes(p.employeeId),
      );
      if (busyPanelist) {
        throw new ConflictException(
          `Interviewer ${busyPanelist.employee.firstName} ${busyPanelist.employee.lastName} has an overlapping interview (${other.roundName})`,
        );
      }
    }
  }

  async findAll(query: InterviewQueryDto, actor: AuthUserContext) {
    const { scopedDept } = this.resolveScope(actor, PermissionAction.READ);

    const where: Prisma.InterviewWhereInput = {
      ...(query.candidateId ? { candidateId: query.candidateId } : {}),
      ...(query.jobOpeningId ? { jobOpeningId: query.jobOpeningId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(scopedDept
        ? {
            OR: [
              { jobOpening: { departmentId: scopedDept } },
              ...(actor.employeeId ? [{ panelists: { some: { employeeId: actor.employeeId } } }] : []),
            ],
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { roundName: { contains: query.search, mode: 'insensitive' } },
              { candidate: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { candidate: { lastName: { contains: query.search, mode: 'insensitive' } } },
              { jobOpening: { title: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.interview.findMany({
        where,
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true, email: true, stage: true } },
          jobOpening: { select: { id: true, code: true, title: true, departmentId: true } },
          panelists: {
            include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
          },
          feedbacks: {
            include: {
              interviewer: { select: { id: true, firstName: true, lastName: true } },
              submittedBy: { select: { id: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { scheduledAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.interview.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async findOne(id: string, actor: AuthUserContext) {
    const interview = await this.prisma.interview.findUnique({
      where: { id },
      include: {
        candidate: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, stage: true } },
        jobOpening: { select: { id: true, code: true, title: true, departmentId: true } },
        panelists: {
          include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
        },
        feedbacks: {
          include: {
            interviewer: { select: { id: true, firstName: true, lastName: true } },
            submittedBy: { select: { id: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!interview) throw new NotFoundException('Interview not found');
    this.assertInterviewAccess(interview, actor, PermissionAction.READ);
    return interview;
  }

  async schedule(dto: ScheduleInterviewDto, actor: AuthUserContext) {
    this.resolveScope(actor, PermissionAction.CREATE);

    const candidate = await this.prisma.candidate.findUnique({
      where: { id: dto.candidateId },
      include: { jobOpening: true },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    if (
      candidate.stage === CandidateStage.REJECTED ||
      candidate.stage === CandidateStage.HIRED ||
      candidate.isArchived
    ) {
      throw new BadRequestException('Cannot schedule interviews for rejected, hired, or archived candidates');
    }

    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('Invalid interview scheduled date/time');
    }

    const roundName = dto.roundName.trim();
    if (!roundName) {
      throw new BadRequestException('Interview round name is required');
    }

    const jobOpeningId = dto.jobOpeningId || candidate.jobOpeningId;
    const duplicateRound = await this.prisma.interview.findFirst({
      where: {
        candidateId: dto.candidateId,
        jobOpeningId,
        status: InterviewStatus.SCHEDULED,
        roundName: { equals: roundName, mode: 'insensitive' },
      },
    });
    if (duplicateRound) {
      throw new ConflictException(`A scheduled "${roundName}" interview already exists for this candidate`);
    }

    const panelists = await this.validatePanelists(dto.panelistEmployeeIds || []);
    const panelistIds = panelists.map((p) => p.id);

    await this.assertNoScheduleOverlap({
      candidateId: dto.candidateId,
      panelistEmployeeIds: panelistIds,
      scheduledAt,
      durationMinutes: dto.durationMinutes ?? 45,
    });

    const interview = await this.prisma.$transaction(async (tx) => {
      let application = dto.applicationId
        ? await tx.candidateApplication.findUnique({ where: { id: dto.applicationId } })
        : await tx.candidateApplication.findUnique({
            where: { candidateId_jobOpeningId: { candidateId: candidate.id, jobOpeningId } },
          });
      if (!application) {
        application = await tx.candidateApplication.create({
          data: { candidateId: candidate.id, jobOpeningId, stage: candidate.stage },
        });
      }

      const created = await tx.interview.create({
        data: {
          candidateId: dto.candidateId,
          applicationId: application.id,
          jobOpeningId,
          roundName,
          scheduledAt,
          durationMinutes: dto.durationMinutes ?? 45,
          mode: dto.mode ?? InterviewMode.VIDEO,
          locationOrLink: dto.locationOrLink?.trim() || null,
          notes: dto.notes?.trim() || null,
          panelists: {
            create: panelistIds.map((employeeId) => ({ employeeId })),
          },
        },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
          panelists: {
            include: { employee: { select: { id: true, firstName: true, lastName: true } } },
          },
        },
      });

      const autoAdvanceFrom: CandidateStage[] = [
        CandidateStage.APPLIED,
        CandidateStage.SCREENING,
        CandidateStage.SHORTLISTED,
      ];
      if (autoAdvanceFrom.includes(candidate.stage)) {
        const prevStage = candidate.stage;
        await tx.candidate.update({
          where: { id: candidate.id },
          data: { stage: CandidateStage.INTERVIEW },
        });
        await tx.candidateApplication.update({
          where: { id: application.id },
          data: { stage: CandidateStage.INTERVIEW, stageUpdatedAt: new Date() },
        });
        await tx.recruitmentStageHistory.create({
          data: {
            candidateId: candidate.id,
            applicationId: application.id,
            jobOpeningId,
            fromStage: prevStage,
            toStage: CandidateStage.INTERVIEW,
            changedByUserId: actor.userId,
            notes: `Auto-moved on scheduling ${roundName}`,
          },
        });
      }

      await tx.recruitmentActivity.create({
        data: {
          candidateId: candidate.id,
          jobOpeningId,
          applicationId: application.id,
          activityType: 'INTERVIEW_SCHEDULED',
          title: `Scheduled ${roundName} for ${candidate.firstName} ${candidate.lastName}`,
          description: `${created.mode} on ${scheduledAt.toISOString()}`,
          actorUserId: actor.userId,
        },
      });

      return created;
    });

    for (const panelist of panelists) {
      if (panelist.userId) {
        await this.notifications
          .notify({
            userId: panelist.userId,
            category: 'INTERVIEW',
            title: `Interview scheduled: ${candidate.firstName} ${candidate.lastName}`,
            message: `You are assigned to "${roundName}" (${dto.mode}) on ${scheduledAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.`,
            actionUrl: '/recruitment/interviews',
            dedupeKey: `interview-sched-${interview.id}-${panelist.id}`,
          })
          .catch((err) => this.logger.warn(`Panelist notification failed: ${String(err)}`));
      }
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'INTERVIEW_SCHEDULED',
      entityType: 'Interview',
      entityId: interview.id,
      afterData: interview,
    });
    return interview;
  }

  async update(id: string, dto: UpdateInterviewDto, actor: AuthUserContext) {
    const existing = await this.prisma.interview.findUnique({
      where: { id },
      include: {
        candidate: true,
        jobOpening: { select: { id: true, departmentId: true } },
        panelists: true,
      },
    });
    if (!existing) throw new NotFoundException('Interview not found');
    this.assertInterviewAccess(existing, actor, PermissionAction.UPDATE);

    if (existing.status === InterviewStatus.COMPLETED || existing.status === InterviewStatus.CANCELLED) {
      throw new BadRequestException(`Cannot modify an interview that is already ${existing.status}`);
    }

    if (dto.status === InterviewStatus.CANCELLED && !dto.cancelReason?.trim()) {
      throw new BadRequestException('Please provide a reason when cancelling an interview');
    }

    const nextScheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : existing.scheduledAt;
    if (Number.isNaN(nextScheduledAt.getTime())) {
      throw new BadRequestException('Invalid scheduled date/time');
    }

    const nextDuration = dto.durationMinutes ?? existing.durationMinutes;
    let nextPanelistIds = existing.panelists.map((p) => p.employeeId);
    let validatedPanelists: Array<{ id: string; userId: string | null }> = [];
    if (dto.panelistEmployeeIds !== undefined) {
      validatedPanelists = await this.validatePanelists(dto.panelistEmployeeIds);
      nextPanelistIds = validatedPanelists.map((p) => p.id);
    }

    const isCancelling = dto.status === InterviewStatus.CANCELLED || dto.status === InterviewStatus.NO_SHOW;
    if (!isCancelling && (dto.scheduledAt || dto.durationMinutes || dto.panelistEmployeeIds)) {
      await this.assertNoScheduleOverlap({
        candidateId: existing.candidateId,
        panelistEmployeeIds: nextPanelistIds,
        scheduledAt: nextScheduledAt,
        durationMinutes: nextDuration,
        excludeInterviewId: id,
      });
    }

    const timeChanged =
      dto.scheduledAt !== undefined && nextScheduledAt.getTime() !== existing.scheduledAt.getTime();

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.panelistEmployeeIds !== undefined) {
        await tx.interviewPanelist.deleteMany({ where: { interviewId: id } });
        if (nextPanelistIds.length > 0) {
          await tx.interviewPanelist.createMany({
            data: nextPanelistIds.map((employeeId) => ({ interviewId: id, employeeId })),
          });
        }
      }

      const row = await tx.interview.update({
        where: { id },
        data: {
          ...(dto.roundName !== undefined ? { roundName: dto.roundName.trim() } : {}),
          ...(dto.scheduledAt !== undefined ? { scheduledAt: nextScheduledAt } : {}),
          ...(timeChanged ? { rescheduledFrom: existing.scheduledAt } : {}),
          ...(dto.durationMinutes !== undefined ? { durationMinutes: nextDuration } : {}),
          ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
          ...(dto.locationOrLink !== undefined ? { locationOrLink: dto.locationOrLink?.trim() || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.status === InterviewStatus.CANCELLED
            ? { cancelledAt: new Date(), cancelReason: dto.cancelReason?.trim() || null }
            : {}),
        },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
          panelists: {
            include: { employee: { select: { id: true, firstName: true, lastName: true } } },
          },
          feedbacks: true,
        },
      });

      const activityType =
        dto.status === InterviewStatus.CANCELLED
          ? 'INTERVIEW_CANCELLED'
          : timeChanged
            ? 'INTERVIEW_RESCHEDULED'
            : 'INTERVIEW_UPDATED';

      await tx.recruitmentActivity.create({
        data: {
          candidateId: existing.candidateId,
          jobOpeningId: existing.jobOpeningId,
          applicationId: existing.applicationId,
          activityType,
          title:
            activityType === 'INTERVIEW_CANCELLED'
              ? `Cancelled ${row.roundName} for ${existing.candidate.firstName} ${existing.candidate.lastName}`
              : activityType === 'INTERVIEW_RESCHEDULED'
                ? `Rescheduled ${row.roundName} for ${existing.candidate.firstName} ${existing.candidate.lastName}`
                : `Updated ${row.roundName}`,
          description: dto.cancelReason || (timeChanged ? `New time: ${nextScheduledAt.toISOString()}` : null),
          actorUserId: actor.userId,
        },
      });

      return row;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action:
        dto.status === InterviewStatus.CANCELLED
          ? 'INTERVIEW_CANCELLED'
          : timeChanged
            ? 'INTERVIEW_RESCHEDULED'
            : 'INTERVIEW_UPDATED',
      entityType: 'Interview',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async submitFeedback(id: string, dto: SubmitFeedbackDto, actor: AuthUserContext) {
    const existing = await this.prisma.interview.findUnique({
      where: { id },
      include: {
        candidate: true,
        jobOpening: { select: { id: true, departmentId: true } },
        panelists: true,
        feedbacks: true,
      },
    });
    if (!existing) throw new NotFoundException('Interview not found');
    this.assertInterviewAccess(existing, actor, PermissionAction.UPDATE);

    if (existing.status === InterviewStatus.CANCELLED) {
      throw new BadRequestException('Cannot submit feedback for a cancelled interview');
    }

    const commentText = (dto.comments || dto.feedback || '').trim();
    const targetStatus = dto.status ?? InterviewStatus.COMPLETED;
    if (targetStatus === InterviewStatus.COMPLETED && !commentText) {
      throw new BadRequestException('Evaluation notes are required for completed interview feedback');
    }

    const alreadySubmittedByUser = existing.feedbacks.find(
      (f) => f.submittedByUserId && f.submittedByUserId === actor.userId,
    );
    if (alreadySubmittedByUser) {
      throw new ConflictException('You have already submitted evaluation feedback for this interview');
    }

    const ratingValue = dto.rating ?? 3;
    const recommendationValue = dto.recommendation || 'HOLD';

    const updated = await this.prisma.$transaction(async (tx) => {
      if (commentText || dto.rating !== undefined) {
        await tx.interviewFeedback.create({
          data: {
            interviewId: id,
            interviewerEmployeeId: actor.employeeId,
            submittedByUserId: actor.userId,
            rating: ratingValue,
            technicalScore: dto.technicalScore ?? null,
            communicationScore: dto.communicationScore ?? null,
            cultureFitScore: dto.cultureFitScore ?? null,
            comments: commentText || 'Interview status recorded',
            recommendation: recommendationValue,
          },
        });
      }

      const allFeedbacks = await tx.interviewFeedback.findMany({
        where: { interviewId: id },
        orderBy: { createdAt: 'asc' },
      });

      const avgRating =
        allFeedbacks.length > 0
          ? Math.round(allFeedbacks.reduce((sum, f) => sum + f.rating, 0) / allFeedbacks.length)
          : ratingValue;

      const row = await tx.interview.update({
        where: { id },
        data: {
          status: targetStatus,
          rating: avgRating,
          feedback: commentText || existing.feedback,
          recommendation: recommendationValue,
        },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true } },
          panelists: {
            include: { employee: { select: { id: true, firstName: true, lastName: true } } },
          },
          feedbacks: {
            include: {
              interviewer: { select: { id: true, firstName: true, lastName: true } },
              submittedBy: { select: { id: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId: existing.candidateId,
          jobOpeningId: existing.jobOpeningId,
          applicationId: existing.applicationId,
          activityType: 'INTERVIEW_FEEDBACK_SUBMITTED',
          title: `Feedback submitted for ${existing.candidate.firstName} ${existing.candidate.lastName} (${existing.roundName})`,
          description: `Rating: ${ratingValue}/5 · Recommendation: ${recommendationValue}`,
          actorUserId: actor.userId,
        },
      });

      return row;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'INTERVIEW_FEEDBACK_SUBMITTED',
      entityType: 'Interview',
      entityId: id,
      beforeData: { status: existing.status, rating: existing.rating },
      afterData: { status: updated.status, rating: updated.rating, recommendation: updated.recommendation },
    });
    return updated;
  }
}

@ApiTags('Interviews')
@ApiBearerAuth()
@Controller('interviews')
export class InterviewsController {
  constructor(private readonly service: InterviewsService) {}

  @Get()
  @RequirePermissions({ module: 'interviews', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List scheduled and completed interviews' })
  findAll(@Query() query: InterviewQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Get(':id')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get interview details with panelists and feedback history' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.findOne(id, actor);
  }

  @Post()
  @RequirePermissions({ module: 'interviews', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Schedule interview round with panelists and overlap checks' })
  schedule(@Body() dto: ScheduleInterviewDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.schedule(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Reschedule, update panelists, or cancel an interview' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInterviewDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Patch(':id/feedback')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Record interview feedback, rating, and outcome' })
  feedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeedbackDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.submitFeedback(id, dto, actor);
  }

  @Post(':id/feedback')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Record interview feedback, rating, and outcome (POST alias)' })
  postFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeedbackDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.submitFeedback(id, dto, actor);
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [InterviewsController],
  providers: [InterviewsService],
  exports: [InterviewsService],
})
export class InterviewsModule {}
