import {
  BadRequestException,
  Body,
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
import {
  GoalStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  ReviewCycleType,
  ReviewStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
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
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateRatingScaleDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  minScore = 1;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  maxScore = 5;

  @ApiProperty({ description: 'Map of score to label' })
  labels: Record<string, string>;
}

export class CreateCycleDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ReviewCycleType })
  @IsEnum(ReviewCycleType)
  cycleType: ReviewCycleType;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiProperty()
  @IsDateString()
  endDate: string;

  @ApiProperty()
  @IsUUID('4')
  ratingScaleId: string;
}

export class CreateGoalDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsUUID('4')
  cycleId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  kpiMetric: string;

  @ApiProperty()
  @IsString()
  targetValue: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  weightage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateGoalDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kpiMetric?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetValue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  progressPct?: number;

  @ApiPropertyOptional({ enum: GoalStatus })
  @IsOptional()
  @IsEnum(GoalStatus)
  status?: GoalStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class CreateReviewDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsUUID('4')
  reviewerId: string;

  @ApiProperty()
  @IsUUID('4')
  cycleId: string;
}

export class SelfAssessmentDto {
  @ApiProperty()
  @IsString()
  selfAssessment: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  selfRating: number;
}

export class ManagerReviewDto {
  @ApiProperty()
  @IsString()
  managerReview: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  managerRating: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  confidentialNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  developmentPlan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  goals?: Array<{ id: string; progressPct: number; status: GoalStatus }>;
}

export class ReviewQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  cycleId?: string;

  @ApiPropertyOptional({ enum: ReviewStatus })
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;
}

@Injectable()
export class PerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  listScales() {
    return this.prisma.ratingScale.findMany({ orderBy: { name: 'asc' } });
  }

  async createScale(dto: CreateRatingScaleDto, actor: AuthUserContext) {
    if (!this.isHr(actor)) {
      throw new ForbiddenException('Only HR Admin can manage global rating scales');
    }
    const scale = await this.prisma.ratingScale.create({
      data: {
        name: dto.name.trim(),
        minScore: dto.minScore,
        maxScore: dto.maxScore,
        labels: dto.labels as Prisma.InputJsonValue,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'RATING_SCALE_CREATED',
      entityType: 'RatingScale',
      entityId: scale.id,
      afterData: scale,
    });
    return scale;
  }

  listCycles() {
    return this.prisma.performanceCycle.findMany({
      include: { ratingScale: true, _count: { select: { goals: true, reviews: true } } },
      orderBy: { startDate: 'desc' },
    });
  }

  async createCycle(dto: CreateCycleDto, actor: AuthUserContext) {
    if (!this.isHr(actor)) {
      throw new ForbiddenException('Only HR Admin can create organization performance cycles');
    }
    if (new Date(dto.endDate) < new Date(dto.startDate)) {
      throw new BadRequestException('Cycle end date must be after the start date');
    }
    const cycle = await this.prisma.performanceCycle.create({
      data: {
        name: dto.name.trim(),
        cycleType: dto.cycleType,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        ratingScaleId: dto.ratingScaleId,
      },
      include: { ratingScale: true },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_CYCLE_CREATED',
      entityType: 'PerformanceCycle',
      entityId: cycle.id,
      afterData: cycle,
    });
    return cycle;
  }

  async listGoals(actor: AuthUserContext, employeeId?: string, cycleId?: string) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'performance',
      PermissionAction.READ,
    );
    const where: Prisma.PerformanceGoalWhereInput = {
      ...(cycleId ? { cycleId } : {}),
      ...(employeeId ? { employeeId } : {}),
      ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
    };
    return this.prisma.performanceGoal.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        cycle: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGoal(dto: CreateGoalDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'performance',
      PermissionAction.CREATE,
    );
    if (visibleIds !== null && !visibleIds.includes(dto.employeeId)) {
      throw new ForbiddenException('You cannot create goals outside your authorized scope');
    }
    const goal = await this.prisma.performanceGoal.create({
      data: {
        employeeId: dto.employeeId,
        cycleId: dto.cycleId,
        title: dto.title.trim(),
        kpiMetric: dto.kpiMetric.trim(),
        targetValue: dto.targetValue.trim(),
        weightage: new Prisma.Decimal(dto.weightage ?? 25),
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      },
      include: { employee: true, cycle: true },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_GOAL_CREATED',
      entityType: 'PerformanceGoal',
      entityId: goal.id,
      afterData: goal,
    });
    return goal;
  }

  async updateGoal(id: string, dto: UpdateGoalDto, actor: AuthUserContext) {
    const goal = await this.prisma.performanceGoal.findUnique({ where: { id } });
    if (!goal) throw new NotFoundException('Performance goal not found');
    await this.assertEmployeeAccess(goal.employeeId, actor, PermissionAction.UPDATE);

    const updated = await this.prisma.performanceGoal.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.kpiMetric !== undefined ? { kpiMetric: dto.kpiMetric } : {}),
        ...(dto.targetValue !== undefined ? { targetValue: dto.targetValue } : {}),
        ...(dto.progressPct !== undefined ? { progressPct: dto.progressPct } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.dueDate !== undefined ? { dueDate: new Date(dto.dueDate) } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_GOAL_UPDATED',
      entityType: 'PerformanceGoal',
      entityId: id,
      beforeData: goal,
      afterData: updated,
    });
    return updated;
  }

  async listReviews(query: ReviewQueryDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'performance',
      PermissionAction.READ,
    );
    const where: Prisma.PerformanceReviewWhereInput = {
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.cycleId ? { cycleId: query.cycleId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(visibleIds !== null
        ? {
            OR: [
              { employeeId: { in: visibleIds } },
              { reviewerId: { in: visibleIds } },
            ],
          }
        : {}),
      ...(query.search
        ? {
            employee: {
              OR: [
                { firstName: { contains: query.search, mode: 'insensitive' } },
                { lastName: { contains: query.search, mode: 'insensitive' } },
                { employeeCode: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.performanceReview.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              department: { select: { name: true } },
              designation: { select: { title: true } },
            },
          },
          reviewer: { select: { id: true, firstName: true, lastName: true } },
          cycle: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.performanceReview.count({ where }),
    ]);

    return {
      data: items.map((r) => this.sanitizeReview(r, actor)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getReview(id: string, actor: AuthUserContext) {
    const review = await this.prisma.performanceReview.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
            designation: { select: { title: true } },
          },
        },
        reviewer: { select: { id: true, firstName: true, lastName: true } },
        cycle: { include: { ratingScale: true } },
      },
    });
    if (!review) throw new NotFoundException('Performance review not found');
    await this.assertEmployeeAccess(review.employeeId, actor, PermissionAction.READ, review.reviewerId);
    return this.sanitizeReview(review, actor);
  }

  async createReview(dto: CreateReviewDto, actor: AuthUserContext) {
    const existing = await this.prisma.performanceReview.findUnique({
      where: { employeeId_cycleId: { employeeId: dto.employeeId, cycleId: dto.cycleId } },
    });
    if (existing) throw new BadRequestException('A review already exists for this employee and cycle');

    const review = await this.prisma.performanceReview.create({
      data: {
        employeeId: dto.employeeId,
        reviewerId: dto.reviewerId,
        cycleId: dto.cycleId,
      },
      include: {
        employee: { select: { firstName: true, lastName: true } },
        cycle: { select: { name: true } },
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_REVIEW_CREATED',
      entityType: 'PerformanceReview',
      entityId: review.id,
      afterData: review,
    });
    return review;
  }

  async submitSelfAssessment(id: string, dto: SelfAssessmentDto, actor: AuthUserContext) {
    const review = await this.prisma.performanceReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Performance review not found');
    if (actor.employeeId !== review.employeeId && !this.isHr(actor)) {
      throw new ForbiddenException('Only the employee can submit a self-assessment');
    }
    if (review.status !== ReviewStatus.DRAFT && review.status !== ReviewStatus.SELF_SUBMITTED) {
      throw new BadRequestException('Self-assessment can no longer be modified');
    }
    const updated = await this.prisma.performanceReview.update({
      where: { id },
      data: {
        selfAssessment: dto.selfAssessment,
        selfRating: new Prisma.Decimal(dto.selfRating),
        selfSubmittedAt: new Date(),
        status: ReviewStatus.SELF_SUBMITTED,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_SELF_ASSESSMENT_SUBMITTED',
      entityType: 'PerformanceReview',
      entityId: id,
    });
    return this.sanitizeReview(updated, actor);
  }

  async submitManagerReview(id: string, dto: ManagerReviewDto, actor: AuthUserContext) {
    const review = await this.prisma.performanceReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Performance review not found');
    if (actor.employeeId !== review.reviewerId && !this.isHr(actor)) {
      throw new ForbiddenException('Only the assigned reviewer can submit the manager review');
    }
    if (review.status === ReviewStatus.COMPLETED) {
      throw new BadRequestException('Completed reviews are locked');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.goals?.length) {
        for (const goal of dto.goals) {
          await tx.performanceGoal.update({
            where: { id: goal.id },
            data: { progressPct: goal.progressPct, status: goal.status },
          });
        }
      }
      return tx.performanceReview.update({
        where: { id },
        data: {
          managerReview: dto.managerReview,
          managerRating: new Prisma.Decimal(dto.managerRating),
          confidentialNotes: dto.confidentialNotes ?? null,
          developmentPlan: dto.developmentPlan ?? null,
          managerReviewedAt: new Date(),
          status: ReviewStatus.MANAGER_REVIEWED,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_MANAGER_REVIEW_SUBMITTED',
      entityType: 'PerformanceReview',
      entityId: id,
    });
    return this.sanitizeReview(updated, actor);
  }

  async finalizeReview(id: string, actor: AuthUserContext) {
    if (!this.isHr(actor)) {
      throw new ForbiddenException('Only HR Admin can finalize performance reviews');
    }
    const review = await this.prisma.performanceReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Performance review not found');
    if (review.status !== ReviewStatus.MANAGER_REVIEWED) {
      throw new BadRequestException('Manager review must be submitted before finalizing');
    }
    const updated = await this.prisma.performanceReview.update({
      where: { id },
      data: {
        status: ReviewStatus.COMPLETED,
        finalRating:
          review.managerRating && review.selfRating
            ? new Prisma.Decimal(review.managerRating).mul(0.7).add(new Prisma.Decimal(review.selfRating).mul(0.3)).toDecimalPlaces(2)
            : review.managerRating,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PERFORMANCE_REVIEW_FINALIZED',
      entityType: 'PerformanceReview',
      entityId: id,
      afterData: { finalRating: updated.finalRating?.toString() },
    });
    return this.sanitizeReview(updated, actor);
  }

  private isHr(actor: AuthUserContext): boolean {
    return (
      actor.roles.includes('HR_ADMIN') ||
      hasPermission(actor, 'performance', PermissionAction.READ) === PermissionScope.ALL
    );
  }

  private async assertEmployeeAccess(
    employeeId: string,
    actor: AuthUserContext,
    action: PermissionAction,
    reviewerId?: string,
  ) {
    if (actor.employeeId === employeeId || actor.employeeId === reviewerId) return;
    if (this.isHr(actor)) return;
    const visible = await this.scopeService.resolveVisibleEmployeeIds(actor, 'performance', action);
    if (visible !== null && !visible.includes(employeeId)) {
      throw new ForbiddenException('You are not authorized to access this performance record');
    }
  }

  private sanitizeReview<T extends { employeeId: string; reviewerId: string; confidentialNotes?: string | null }>(
    review: T,
    actor: AuthUserContext,
  ): T {
    const canSeeConfidential =
      this.isHr(actor) || actor.employeeId === review.reviewerId;
    if (!canSeeConfidential) {
      return { ...review, confidentialNotes: null };
    }
    return review;
  }
}

@ApiTags('Performance')
@ApiBearerAuth()
@Controller('performance')
export class PerformanceController {
  constructor(private readonly service: PerformanceService) {}

  @Get('scales')
  @RequirePermissions({ module: 'performance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List configurable rating scales' })
  scales() {
    return this.service.listScales();
  }

  @Post('scales')
  @RequirePermissions({ module: 'performance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a rating scale' })
  createScale(@Body() dto: CreateRatingScaleDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createScale(dto, actor);
  }

  @Get('cycles')
  @RequirePermissions({ module: 'performance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List performance review cycles' })
  cycles() {
    return this.service.listCycles();
  }

  @Post('cycles')
  @RequirePermissions({ module: 'performance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a performance review cycle' })
  createCycle(@Body() dto: CreateCycleDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createCycle(dto, actor);
  }

  @Get('goals')
  @RequirePermissions({ module: 'performance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List goals within authorized scope' })
  goals(
    @CurrentUser() actor: AuthUserContext,
    @Query('employeeId') employeeId?: string,
    @Query('cycleId') cycleId?: string,
  ) {
    return this.service.listGoals(actor, employeeId, cycleId);
  }

  @Post('goals')
  @RequirePermissions({ module: 'performance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create an employee goal' })
  createGoal(@Body() dto: CreateGoalDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createGoal(dto, actor);
  }

  @Patch('goals/:id')
  @RequirePermissions({ module: 'performance', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update goal progress or status' })
  updateGoal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGoalDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateGoal(id, dto, actor);
  }

  @Get('reviews')
  @RequirePermissions({ module: 'performance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List performance reviews with confidential-field masking' })
  reviews(@Query() query: ReviewQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.listReviews(query, actor);
  }

  @Get('reviews/:id')
  @RequirePermissions({ module: 'performance', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get a single performance review' })
  review(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.getReview(id, actor);
  }

  @Post('reviews')
  @RequirePermissions({ module: 'performance', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a performance review assignment' })
  createReview(@Body() dto: CreateReviewDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createReview(dto, actor);
  }

  @Post('reviews/:id/self-assessment')
  @RequirePermissions({ module: 'performance', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Submit employee self-assessment' })
  selfAssessment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SelfAssessmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.submitSelfAssessment(id, dto, actor);
  }

  @Post('reviews/:id/manager-review')
  @RequirePermissions({ module: 'performance', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Submit manager review and feedback' })
  managerReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ManagerReviewDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.submitManagerReview(id, dto, actor);
  }

  @Post('reviews/:id/finalize')
  @RequirePermissions({ module: 'performance', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Finalize and lock a performance review' })
  finalize(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.finalizeReview(id, actor);
  }
}

@Module({
  controllers: [PerformanceController],
  providers: [PerformanceService],
  exports: [PerformanceService],
})
export class PerformanceModule {}
