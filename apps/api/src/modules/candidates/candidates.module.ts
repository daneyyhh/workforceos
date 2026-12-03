import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  CandidateStage,
  EmploymentStatus,
  JobOpeningStatus,
  OfferStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { Type } from 'class-transformer';
import { stringify } from 'csv-stringify/sync';
import { Response } from 'express';
import {
  IsArray,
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
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import { StorageService } from '../../common/storage/storage.service';
import {
  AuthUserContext,
  CurrentUser,
  RequirePermissions,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { NotificationsService } from '../notifications/notifications.service';
import { OfferPdfService } from './offer-pdf.service';

const ALLOWED_RESUME_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_RESUME_EXTENSIONS = new Set(['.pdf', '.docx']);
const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export class CreateCandidateDto {
  @ApiProperty()
  @IsUUID('4')
  jobOpeningId: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentCompany?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  totalExperienceYrs?: string;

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
  currentCtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  expectedCtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  noticePeriodDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCandidateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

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
  location?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentCompany?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  totalExperienceYrs?: string | null;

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
  currentCtc?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  expectedCtc?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  noticePeriodDays?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedinUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}

export class AssignCandidateJobDto {
  @ApiProperty()
  @IsUUID('4')
  jobOpeningId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCandidateStageDto {
  @ApiProperty({ enum: CandidateStage })
  @IsEnum(CandidateStage)
  stage: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  applicationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export class CreateOfferDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  candidateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  applicationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  offeredPosition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  designationId?: string;

  @ApiProperty()
  @IsNumberString()
  offeredAnnualCtc: string;

  @ApiProperty()
  @IsDateString()
  proposedJoiningDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ enum: OfferStatus, default: OfferStatus.SENT })
  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateOfferStatusDto {
  @ApiProperty({ enum: OfferStatus })
  @IsEnum(OfferStatus)
  status: OfferStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  declinedReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  withdrawalReason?: string;
}

export class OfferQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: OfferStatus })
  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  candidateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;
}

export class ConvertCandidateDto {
  @ApiPropertyOptional({ description: 'Auto-generated if omitted' })
  @IsOptional()
  @IsString()
  employeeCode?: string;

  @ApiProperty()
  @IsDateString()
  joiningDate: string;

  @ApiProperty()
  @IsString()
  workLocation: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  designationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  reportingManagerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  workEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  annualCtc?: string;
}

export class CandidateQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CandidateStage })
  @IsOptional()
  @IsEnum(CandidateStage)
  stage?: CandidateStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  jobOpeningId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  archived?: string;
}

@Injectable()
export class CandidatesService {
  private readonly logger = new Logger(CandidatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly auditLogs: AuditLogsService,
    private readonly offerPdf: OfferPdfService,
    private readonly notifications: NotificationsService,
  ) {}

  private resolveDepartmentScope(actor: AuthUserContext, action: PermissionAction): string | null {
    const scope = hasPermission(actor, 'candidates', action);
    if (!scope) {
      throw new ForbiddenException(`Missing permission candidates:${action}`);
    }
    if (scope === PermissionScope.ALL) return null;
    if (scope === PermissionScope.DEPARTMENT) {
      if (!actor.departmentId) {
        throw new ForbiddenException('Department context missing for scoped candidate access');
      }
      return actor.departmentId;
    }
    throw new ForbiddenException('Insufficient scope for candidate access');
  }

  private sanitizeDocument<T extends Record<string, unknown>>(doc: T): Omit<T, 'storageKey' | 'checksumSha256'> {
    const copy = { ...doc };
    delete copy.storageKey;
    delete copy.checksumSha256;
    return copy;
  }

  private sanitizeCandidate<T extends Record<string, any>>(cand: T): T {
    const copy: Record<string, any> = { ...cand };
    const hasResume = Boolean(copy.resumeStorageKey || (Array.isArray(copy.documents) && copy.documents.length > 0));
    delete copy.resumeStorageKey;
    copy.hasResume = hasResume;
    if (Array.isArray(copy.documents)) {
      copy.documents = copy.documents.map((d: Record<string, unknown>) => this.sanitizeDocument(d));
    }
    return copy as T;
  }

  private async findCandidateOrThrow(id: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id },
      include: {
        jobOpening: { select: { id: true, code: true, title: true, departmentId: true, designationId: true, location: true, employmentType: true } },
        applications: {
          include: {
            jobOpening: { select: { id: true, code: true, title: true, departmentId: true, designationId: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        convertedEmployee: { select: { id: true, employeeCode: true, workEmail: true } },
      },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    return candidate;
  }

  private assertCandidateScope(
    candidate: { jobOpening?: { departmentId: string } | null; applications?: Array<{ jobOpening?: { departmentId: string } | null }> },
    actor: AuthUserContext,
    action: PermissionAction,
  ) {
    const scopedDept = this.resolveDepartmentScope(actor, action);
    if (!scopedDept) return;
    const matchesPrimary = candidate.jobOpening?.departmentId === scopedDept;
    const matchesAnyApp = (candidate.applications ?? []).some((a) => a.jobOpening?.departmentId === scopedDept);
    if (!matchesPrimary && !matchesAnyApp) {
      throw new ForbiddenException('You are not authorized to access candidates outside your department');
    }
  }

  async findAll(query: CandidateQueryDto, actor: AuthUserContext) {
    const scopedDept = this.resolveDepartmentScope(actor, PermissionAction.READ);
    const includeArchived = query.archived === 'true';

    const where: Prisma.CandidateWhereInput = {
      deletedAt: includeArchived ? undefined : null,
      isArchived: includeArchived ? undefined : false,
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.source ? { source: { contains: query.source, mode: 'insensitive' } } : {}),
      ...(query.jobOpeningId
        ? {
            OR: [
              { jobOpeningId: query.jobOpeningId },
              { applications: { some: { jobOpeningId: query.jobOpeningId } } },
            ],
          }
        : {}),
      ...(scopedDept
        ? {
            OR: [
              { jobOpening: { departmentId: scopedDept } },
              { applications: { some: { jobOpening: { departmentId: scopedDept } } } },
            ],
          }
        : query.departmentId
          ? { jobOpening: { departmentId: query.departmentId } }
          : {}),
      ...(query.search
        ? {
            AND: [
              {
                OR: [
                  { firstName: { contains: query.search, mode: 'insensitive' } },
                  { lastName: { contains: query.search, mode: 'insensitive' } },
                  { email: { contains: query.search, mode: 'insensitive' } },
                  { phone: { contains: query.search, mode: 'insensitive' } },
                  { currentCompany: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
    };

    const allowedSort = new Set([
      'createdAt',
      'firstName',
      'lastName',
      'expectedCtc',
      'totalExperienceYrs',
      'stage',
    ]);
    const sortBy = query.sortBy && allowedSort.has(query.sortBy) ? query.sortBy : 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.candidate.findMany({
        where,
        include: {
          jobOpening: {
            select: {
              id: true,
              code: true,
              title: true,
              departmentId: true,
              department: { select: { id: true, name: true } },
            },
          },
          applications: {
            include: { jobOpening: { select: { id: true, code: true, title: true } } },
            orderBy: { stageUpdatedAt: 'desc' },
          },
          offers: { orderBy: { createdAt: 'desc' }, take: 3 },
          convertedEmployee: { select: { id: true, employeeCode: true } },
          _count: { select: { interviews: true, documents: true } },
        },
        orderBy: { [sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.candidate.count({ where }),
    ]);

    return {
      data: items.map((item) => this.sanitizeCandidate(item)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async findOne(id: string, actor: AuthUserContext) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id },
      include: {
        jobOpening: {
          include: {
            department: { select: { id: true, code: true, name: true } },
            designation: { select: { id: true, code: true, title: true } },
          },
        },
        applications: {
          include: {
            jobOpening: {
              select: {
                id: true,
                code: true,
                title: true,
                status: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, title: true } },
              },
            },
          },
          orderBy: { appliedAt: 'desc' },
        },
        stageHistory: {
          include: {
            jobOpening: { select: { id: true, code: true, title: true } },
            changedBy: { select: { id: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        interviews: {
          include: {
            jobOpening: { select: { id: true, code: true, title: true } },
            panelists: {
              include: {
                employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
              },
            },
            feedbacks: {
              include: {
                interviewer: { select: { id: true, firstName: true, lastName: true } },
                submittedBy: { select: { id: true, email: true } },
              },
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: { scheduledAt: 'desc' },
        },
        offers: {
          include: {
            jobOpening: { select: { id: true, code: true, title: true } },
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        documents: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
        },
        activities: {
          include: {
            actor: { select: { id: true, email: true } },
            jobOpening: { select: { id: true, code: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 40,
        },
        convertedEmployee: {
          select: { id: true, employeeCode: true, workEmail: true, employmentStatus: true, joiningDate: true },
        },
      },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    this.assertCandidateScope(candidate, actor, PermissionAction.READ);
    return this.sanitizeCandidate(candidate);
  }

  async create(dto: CreateCandidateDto, actor: AuthUserContext) {
    this.resolveDepartmentScope(actor, PermissionAction.CREATE);

    const job = await this.prisma.jobOpening.findFirst({
      where: { id: dto.jobOpeningId, deletedAt: null },
    });
    if (!job) throw new NotFoundException('Job opening not found');
    if (job.status === JobOpeningStatus.CLOSED || job.status === JobOpeningStatus.ARCHIVED) {
      throw new BadRequestException('Cannot add candidates to a closed or archived job opening');
    }

    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();
    const existingByEmail = await this.prisma.candidate.findUnique({ where: { email } });
    if (existingByEmail) {
      throw new ConflictException(
        `A candidate with email ${email} already exists. Open their profile to assign them to another opening.`,
      );
    }

    const normalizedDigits = phone.replace(/\D/g, '');
    if (normalizedDigits.length >= 10) {
      const possibleDuplicate = await this.prisma.candidate.findFirst({
        where: {
          deletedAt: null,
          firstName: { equals: dto.firstName.trim(), mode: 'insensitive' },
          lastName: { equals: dto.lastName.trim(), mode: 'insensitive' },
          phone: { contains: normalizedDigits.slice(-10) },
        },
      });
      if (possibleDuplicate) {
        throw new ConflictException(
          `Candidate ${possibleDuplicate.firstName} ${possibleDuplicate.lastName} with the same phone number already exists`,
        );
      }
    }

    const candidate = await this.prisma.$transaction(async (tx) => {
      const created = await tx.candidate.create({
        data: {
          jobOpeningId: dto.jobOpeningId,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email,
          phone,
          location: dto.location?.trim() || null,
          currentCompany: dto.currentCompany?.trim() || null,
          totalExperienceYrs: dto.totalExperienceYrs ? new Prisma.Decimal(dto.totalExperienceYrs) : null,
          qualifications: dto.qualifications?.trim() || null,
          skills: (dto.skills ?? []).map((s) => s.trim()).filter(Boolean),
          currentCtc: dto.currentCtc ? new Prisma.Decimal(dto.currentCtc) : null,
          expectedCtc: dto.expectedCtc ? new Prisma.Decimal(dto.expectedCtc) : null,
          noticePeriodDays: dto.noticePeriodDays ?? null,
          linkedinUrl: dto.linkedinUrl?.trim() || null,
          source: dto.source?.trim() || 'Direct',
          notes: dto.notes?.trim() || null,
          stage: CandidateStage.APPLIED,
        },
        include: { jobOpening: true },
      });

      const application = await tx.candidateApplication.create({
        data: {
          candidateId: created.id,
          jobOpeningId: dto.jobOpeningId,
          stage: CandidateStage.APPLIED,
          source: created.source,
          notes: created.notes,
        },
      });

      await tx.recruitmentStageHistory.create({
        data: {
          candidateId: created.id,
          applicationId: application.id,
          jobOpeningId: dto.jobOpeningId,
          fromStage: null,
          toStage: CandidateStage.APPLIED,
          changedByUserId: actor.userId,
          notes: created.notes || 'Candidate registered',
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          jobOpeningId: dto.jobOpeningId,
          candidateId: created.id,
          applicationId: application.id,
          activityType: 'CANDIDATE_CREATED',
          title: `Candidate ${created.firstName} ${created.lastName} added`,
          description: `Applied for ${job.title} (${job.code}) via ${created.source}`,
          actorUserId: actor.userId,
        },
      });

      return created;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_CREATED',
      entityType: 'Candidate',
      entityId: candidate.id,
      afterData: this.sanitizeCandidate(candidate),
    });
    return this.sanitizeCandidate(candidate);
  }

  async update(id: string, dto: UpdateCandidateDto, actor: AuthUserContext) {
    const existing = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(existing, actor, PermissionAction.UPDATE);

    if (dto.email && dto.email.trim().toLowerCase() !== existing.email) {
      const collision = await this.prisma.candidate.findUnique({
        where: { email: dto.email.trim().toLowerCase() },
      });
      if (collision) {
        throw new ConflictException(`Another candidate already uses email ${dto.email.trim().toLowerCase()}`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.candidate.update({
        where: { id },
        data: {
          ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
          ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
          ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.location !== undefined ? { location: dto.location?.trim() || null } : {}),
          ...(dto.currentCompany !== undefined ? { currentCompany: dto.currentCompany?.trim() || null } : {}),
          ...(dto.totalExperienceYrs !== undefined
            ? { totalExperienceYrs: dto.totalExperienceYrs ? new Prisma.Decimal(dto.totalExperienceYrs) : null }
            : {}),
          ...(dto.qualifications !== undefined ? { qualifications: dto.qualifications?.trim() || null } : {}),
          ...(dto.skills !== undefined ? { skills: dto.skills.map((s) => s.trim()).filter(Boolean) } : {}),
          ...(dto.currentCtc !== undefined
            ? { currentCtc: dto.currentCtc ? new Prisma.Decimal(dto.currentCtc) : null }
            : {}),
          ...(dto.expectedCtc !== undefined
            ? { expectedCtc: dto.expectedCtc ? new Prisma.Decimal(dto.expectedCtc) : null }
            : {}),
          ...(dto.noticePeriodDays !== undefined ? { noticePeriodDays: dto.noticePeriodDays } : {}),
          ...(dto.linkedinUrl !== undefined ? { linkedinUrl: dto.linkedinUrl?.trim() || null } : {}),
          ...(dto.source !== undefined ? { source: dto.source?.trim() || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(dto.isArchived !== undefined
            ? {
                isArchived: dto.isArchived,
                archivedAt: dto.isArchived ? new Date() : null,
                deletedAt: dto.isArchived ? new Date() : null,
              }
            : {}),
        },
        include: { jobOpening: true },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId: id,
          jobOpeningId: row.jobOpeningId,
          activityType: dto.isArchived ? 'CANDIDATE_ARCHIVED' : 'CANDIDATE_UPDATED',
          title: dto.isArchived
            ? `Candidate ${row.firstName} ${row.lastName} archived`
            : `Candidate profile updated`,
          actorUserId: actor.userId,
        },
      });
      return row;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_UPDATED',
      entityType: 'Candidate',
      entityId: id,
      beforeData: this.sanitizeCandidate(existing),
      afterData: this.sanitizeCandidate(updated),
    });
    return this.sanitizeCandidate(updated);
  }

  async archiveOrDelete(id: string, actor: AuthUserContext) {
    const existing = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(existing, actor, PermissionAction.DELETE);
    if (existing.convertedEmployee) {
      throw new BadRequestException('Cannot delete or archive a candidate already converted into an employee');
    }

    const archived = await this.prisma.$transaction(async (tx) => {
      const row = await tx.candidate.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: new Date(),
          deletedAt: new Date(),
        },
      });
      await tx.recruitmentActivity.create({
        data: {
          candidateId: id,
          jobOpeningId: existing.jobOpeningId,
          activityType: 'CANDIDATE_ARCHIVED',
          title: `Candidate ${existing.firstName} ${existing.lastName} archived`,
          actorUserId: actor.userId,
        },
      });
      return row;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_ARCHIVED',
      entityType: 'Candidate',
      entityId: id,
      beforeData: this.sanitizeCandidate(existing),
    });
    return { archived: true, id: archived.id };
  }

  async assignToJob(candidateId: string, dto: AssignCandidateJobDto, actor: AuthUserContext) {
    const candidate = await this.findCandidateOrThrow(candidateId);
    this.assertCandidateScope(candidate, actor, PermissionAction.UPDATE);

    const job = await this.prisma.jobOpening.findFirst({
      where: { id: dto.jobOpeningId, deletedAt: null },
    });
    if (!job) throw new NotFoundException('Job opening not found');
    if (job.status === JobOpeningStatus.CLOSED || job.status === JobOpeningStatus.ARCHIVED) {
      throw new BadRequestException('Cannot assign candidate to a closed or archived opening');
    }

    const existingApp = await this.prisma.candidateApplication.findUnique({
      where: { candidateId_jobOpeningId: { candidateId, jobOpeningId: dto.jobOpeningId } },
    });
    if (existingApp) {
      throw new ConflictException(`Candidate is already assigned to ${job.code} · ${job.title}`);
    }

    const application = await this.prisma.$transaction(async (tx) => {
      const createdApp = await tx.candidateApplication.create({
        data: {
          candidateId,
          jobOpeningId: dto.jobOpeningId,
          stage: CandidateStage.APPLIED,
          source: dto.source?.trim() || candidate.source || 'Internal Assignment',
          notes: dto.notes?.trim() || null,
        },
        include: { jobOpening: true },
      });

      await tx.candidate.update({
        where: { id: candidateId },
        data: { jobOpeningId: dto.jobOpeningId, stage: CandidateStage.APPLIED },
      });

      await tx.recruitmentStageHistory.create({
        data: {
          candidateId,
          applicationId: createdApp.id,
          jobOpeningId: dto.jobOpeningId,
          fromStage: null,
          toStage: CandidateStage.APPLIED,
          changedByUserId: actor.userId,
          notes: dto.notes?.trim() || `Assigned to ${job.code} · ${job.title}`,
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId,
          jobOpeningId: dto.jobOpeningId,
          applicationId: createdApp.id,
          activityType: 'APPLICATION_ASSIGNED',
          title: `Assigned ${candidate.firstName} ${candidate.lastName} to ${job.code}`,
          description: job.title,
          actorUserId: actor.userId,
        },
      });
      return createdApp;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_ASSIGNED_TO_JOB',
      entityType: 'CandidateApplication',
      entityId: application.id,
      afterData: application,
    });
    return application;
  }

  async uploadResume(id: string, file: Express.Multer.File, actor: AuthUserContext) {
    const candidate = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(candidate, actor, PermissionAction.UPDATE);

    const stored = await this.storage.putPrivateObject({
      prefix: `candidates/${id}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
      allowedMimeTypes: ALLOWED_RESUME_MIME_TYPES,
      allowedExtensions: ALLOWED_RESUME_EXTENSIONS,
      maxBytes: MAX_RESUME_BYTES,
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.candidateDocument.create({
        data: {
          candidateId: id,
          title: 'Resume / CV',
          category: 'RESUME',
          fileName: file.originalname,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          storageKey: stored.storageKey,
          checksumSha256: stored.checksumSha256,
          uploadedByUserId: actor.userId,
        },
      });

      const updated = await tx.candidate.update({
        where: { id },
        data: {
          resumeStorageKey: stored.storageKey,
          resumeFileName: file.originalname,
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId: id,
          jobOpeningId: candidate.jobOpeningId,
          activityType: 'RESUME_UPLOADED',
          title: `Resume uploaded (${file.originalname})`,
          actorUserId: actor.userId,
        },
      });

      return { updated, doc };
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_RESUME_UPLOADED',
      entityType: 'CandidateDocument',
      entityId: result.doc.id,
      afterData: { candidateId: id, fileName: file.originalname, mimeType: stored.mimeType, fileSizeBytes: stored.fileSizeBytes },
    });

    return {
      ...this.sanitizeCandidate(result.updated),
      latestDocument: this.sanitizeDocument(result.doc),
    };
  }

  async getResumeDownloadUrl(id: string, actor: AuthUserContext, documentId?: string) {
    const candidate = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(candidate, actor, PermissionAction.READ);

    const doc = documentId
      ? await this.prisma.candidateDocument.findFirst({
          where: { id: documentId, candidateId: id, deletedAt: null },
        })
      : await this.prisma.candidateDocument.findFirst({
          where: { candidateId: id, deletedAt: null },
          orderBy: { createdAt: 'desc' },
        });

    const storageKey = doc?.storageKey || candidate.resumeStorageKey;
    const fileName = doc?.fileName || candidate.resumeFileName || 'resume.pdf';
    const mimeType =
      doc?.mimeType ||
      (fileName.toLowerCase().endsWith('.docx')
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf');

    if (!storageKey) {
      throw new NotFoundException('Candidate resume not found');
    }

    const signed = await this.storage.createSignedDownloadUrl({
      storageKey,
      fileName,
      mimeType,
      ttlSeconds: 300,
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_RESUME_DOWNLOAD_REQUESTED',
      entityType: 'Candidate',
      entityId: id,
      metadata: { documentId: doc?.id ?? null, fileName },
    });

    return { ...signed, fileName, mimeType };
  }

  async downloadDocumentStream(id: string, actor: AuthUserContext, documentId?: string) {
    const candidate = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(candidate, actor, PermissionAction.READ);

    const doc = documentId
      ? await this.prisma.candidateDocument.findFirst({
          where: { id: documentId, candidateId: id, deletedAt: null },
        })
      : await this.prisma.candidateDocument.findFirst({
          where: { candidateId: id, deletedAt: null },
          orderBy: { createdAt: 'desc' },
        });

    const storageKey = doc?.storageKey || candidate.resumeStorageKey;
    const fileName = doc?.fileName || candidate.resumeFileName || 'resume.pdf';
    const mimeType =
      doc?.mimeType ||
      (fileName.toLowerCase().endsWith('.docx')
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf');

    if (!storageKey) {
      throw new NotFoundException('Candidate resume not found');
    }

    const buffer = await this.storage.readPrivateObject(storageKey);

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_DOCUMENT_DOWNLOADED',
      entityType: 'Candidate',
      entityId: id,
      metadata: { documentId: doc?.id ?? null, fileName },
    });

    return { buffer, fileName, mimeType };
  }

  async updateStage(id: string, dto: UpdateCandidateStageDto, actor: AuthUserContext) {
    const existing = await this.findCandidateOrThrow(id);
    this.assertCandidateScope(existing, actor, PermissionAction.UPDATE);

    if (existing.convertedEmployee || existing.stage === CandidateStage.HIRED) {
      throw new BadRequestException('Cannot change pipeline stage of a hired/converted candidate');
    }
    if (dto.stage === CandidateStage.REJECTED && !dto.rejectionReason?.trim() && !dto.notes?.trim()) {
      throw new BadRequestException('Please provide a rejection reason when rejecting a candidate');
    }

    const targetJobId = dto.jobOpeningId || existing.jobOpeningId;
    const updated = await this.prisma.$transaction(async (tx) => {
      let application = dto.applicationId
        ? await tx.candidateApplication.findUnique({ where: { id: dto.applicationId } })
        : await tx.candidateApplication.findUnique({
            where: { candidateId_jobOpeningId: { candidateId: id, jobOpeningId: targetJobId } },
          });

      if (!application) {
        application = await tx.candidateApplication.create({
          data: {
            candidateId: id,
            jobOpeningId: targetJobId,
            stage: existing.stage,
            source: existing.source,
          },
        });
      }

      const fromStage = application.stage;
      const reasonText = dto.stage === CandidateStage.REJECTED ? (dto.rejectionReason?.trim() || dto.notes?.trim() || null) : null;

      await tx.candidateApplication.update({
        where: { id: application.id },
        data: {
          stage: dto.stage,
          stageUpdatedAt: new Date(),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
          ...(reasonText ? { rejectionReason: reasonText } : {}),
        },
      });

      const cand = await tx.candidate.update({
        where: { id },
        data: {
          ...(targetJobId === existing.jobOpeningId || !existing.jobOpeningId
            ? { stage: dto.stage, jobOpeningId: targetJobId }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
          ...(reasonText ? { rejectionReason: reasonText } : {}),
        },
        include: { jobOpening: true },
      });

      await tx.recruitmentStageHistory.create({
        data: {
          candidateId: id,
          applicationId: application.id,
          jobOpeningId: application.jobOpeningId,
          fromStage,
          toStage: dto.stage,
          changedByUserId: actor.userId,
          notes: dto.notes?.trim() || null,
          rejectionReason: reasonText,
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId: id,
          jobOpeningId: application.jobOpeningId,
          applicationId: application.id,
          activityType: 'STAGE_CHANGED',
          title: `${existing.firstName} ${existing.lastName} moved from ${fromStage} to ${dto.stage}`,
          description: reasonText || dto.notes?.trim() || null,
          actorUserId: actor.userId,
          metadata: { fromStage, toStage: dto.stage },
        },
      });

      return cand;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_STAGE_UPDATED',
      entityType: 'Candidate',
      entityId: id,
      beforeData: { stage: existing.stage },
      afterData: { stage: updated.stage, rejectionReason: updated.rejectionReason },
    });
    return this.sanitizeCandidate(updated);
  }

  async exportCsv(query: CandidateQueryDto, actor: AuthUserContext) {
    const res = await this.findAll({ ...query, page: 1, limit: 200 } as CandidateQueryDto, actor);
    const records = res.data.map((c: any) => ({
      FirstName: c.firstName,
      LastName: c.lastName,
      Email: c.email,
      Phone: c.phone,
      JobCode: c.jobOpening?.code ?? '',
      JobTitle: c.jobOpening?.title ?? '',
      Stage: c.stage,
      CurrentCompany: c.currentCompany ?? '',
      ExperienceYears: c.totalExperienceYrs?.toString() ?? '',
      ExpectedCtcINR: c.expectedCtc?.toString() ?? '',
      Source: c.source ?? '',
      CreatedAt: c.createdAt ? new Date(c.createdAt).toISOString() : '',
    }));

    const csv = stringify(records, { header: true });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATES_EXPORTED',
      entityType: 'Candidate',
      metadata: { count: records.length, filters: query },
    });

    return csv;
  }

  private async generateNextOfferNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `OFR-${year}-`;
    const rows = await tx.offer.findMany({
      where: { offerNumber: { startsWith: prefix } },
      select: { offerNumber: true },
    });
    let max = 0;
    for (const r of rows) {
      const m = r.offerNumber ? /^OFR-\d{4}-(\d+)$/.exec(r.offerNumber) : null;
      if (m) max = Math.max(max, Number(m[1]));
    }
    return `${prefix}${String(max + 1).padStart(4, '0')}`;
  }

  async listOffers(query: OfferQueryDto, actor: AuthUserContext) {
    const scopedDept = this.resolveDepartmentScope(actor, PermissionAction.READ);
    const where: Prisma.OfferWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.candidateId ? { candidateId: query.candidateId } : {}),
      ...(query.jobOpeningId ? { jobOpeningId: query.jobOpeningId } : {}),
      ...(scopedDept ? { jobOpening: { departmentId: scopedDept } } : {}),
      ...(query.search
        ? {
            OR: [
              { offerNumber: { contains: query.search, mode: 'insensitive' } },
              { offeredPosition: { contains: query.search, mode: 'insensitive' } },
              { candidate: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { candidate: { lastName: { contains: query.search, mode: 'insensitive' } } },
              { candidate: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.offer.findMany({
        where,
        include: {
          candidate: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              stage: true,
              convertedEmployee: { select: { id: true, employeeCode: true } },
            },
          },
          jobOpening: {
            select: {
              id: true,
              code: true,
              title: true,
              location: true,
              employmentType: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, title: true } },
            },
          },
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.offer.count({ where }),
    ]);

    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async createOffer(candidateId: string, dto: CreateOfferDto, actor: AuthUserContext) {
    const candidate = await this.findCandidateOrThrow(candidateId);
    this.assertCandidateScope(candidate, actor, PermissionAction.APPROVE);

    if (candidate.stage === CandidateStage.REJECTED || candidate.stage === CandidateStage.HIRED || candidate.convertedEmployee) {
      throw new BadRequestException('Cannot issue an offer for a rejected or already hired candidate');
    }

    const jobOpeningId = dto.jobOpeningId || candidate.jobOpeningId;
    const job = await this.prisma.jobOpening.findUnique({ where: { id: jobOpeningId } });
    if (!job) throw new NotFoundException('Job opening not found');

    const requestedStatus = dto.status ?? OfferStatus.SENT;
    if (requestedStatus !== OfferStatus.DRAFT && requestedStatus !== OfferStatus.SENT) {
      throw new BadRequestException('New offers can only be created in DRAFT or SENT status');
    }

    const activeOffer = await this.prisma.offer.findFirst({
      where: {
        candidateId,
        jobOpeningId,
        status: { in: [OfferStatus.DRAFT, OfferStatus.SENT, OfferStatus.ACCEPTED] },
      },
    });
    if (activeOffer) {
      throw new ConflictException(
        `An active offer (${activeOffer.offerNumber || activeOffer.id}) already exists for this candidate`,
      );
    }

    const joining = new Date(dto.proposedJoiningDate);
    const defaultExpiry = new Date();
    defaultExpiry.setUTCDate(defaultExpiry.getUTCDate() + 14);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : defaultExpiry;

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    if (expiresAt < todayStart) {
      throw new BadRequestException('Offer expiration date cannot be in the past');
    }

    const offer = await this.prisma.$transaction(async (tx) => {
      const offerNumber = await this.generateNextOfferNumber(tx);
      let application = dto.applicationId
        ? await tx.candidateApplication.findUnique({ where: { id: dto.applicationId } })
        : await tx.candidateApplication.findUnique({
            where: { candidateId_jobOpeningId: { candidateId, jobOpeningId } },
          });
      if (!application) {
        application = await tx.candidateApplication.create({
          data: { candidateId, jobOpeningId, stage: candidate.stage },
        });
      }

      const created = await tx.offer.create({
        data: {
          offerNumber,
          candidateId,
          applicationId: application.id,
          jobOpeningId,
          offeredPosition: dto.offeredPosition?.trim() || job.title,
          departmentId: dto.departmentId ?? job.departmentId,
          designationId: dto.designationId ?? job.designationId,
          offeredAnnualCtc: new Prisma.Decimal(dto.offeredAnnualCtc),
          proposedJoiningDate: joining,
          expiresAt,
          status: requestedStatus,
          sentAt: requestedStatus === OfferStatus.SENT ? new Date() : null,
          remarks: dto.remarks?.trim() || null,
          createdByUserId: actor.userId,
        },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true, email: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true } },
        },
      });

      if (requestedStatus === OfferStatus.SENT) {
        const prevStage = application.stage;
        await tx.candidateApplication.update({
          where: { id: application.id },
          data: { stage: CandidateStage.OFFERED, stageUpdatedAt: new Date() },
        });
        await tx.candidate.update({
          where: { id: candidateId },
          data: { stage: CandidateStage.OFFERED },
        });
        await tx.recruitmentStageHistory.create({
          data: {
            candidateId,
            applicationId: application.id,
            jobOpeningId,
            fromStage: prevStage,
            toStage: CandidateStage.OFFERED,
            changedByUserId: actor.userId,
            notes: `Offer ${offerNumber} sent (${dto.offeredAnnualCtc} INR)`,
          },
        });
      }

      await tx.recruitmentActivity.create({
        data: {
          candidateId,
          jobOpeningId,
          applicationId: application.id,
          activityType: 'OFFER_GENERATED',
          title: `Offer ${offerNumber} ${requestedStatus === OfferStatus.SENT ? 'sent' : 'drafted'} for ${candidate.firstName} ${candidate.lastName}`,
          description: `${created.offeredPosition} · ₹${dto.offeredAnnualCtc}`,
          actorUserId: actor.userId,
        },
      });

      return created;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFER_GENERATED',
      entityType: 'Offer',
      entityId: offer.id,
      afterData: offer,
    });
    return offer;
  }

  async updateOfferStatus(offerId: string, dto: UpdateOfferStatusDto, actor: AuthUserContext) {
    const existing = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: {
        candidate: true,
        jobOpening: true,
      },
    });
    if (!existing) throw new NotFoundException('Offer not found');
    this.assertCandidateScope({ jobOpening: existing.jobOpening }, actor, PermissionAction.APPROVE);

    const terminalStatuses: OfferStatus[] = [
      OfferStatus.DECLINED,
      OfferStatus.EXPIRED,
      OfferStatus.WITHDRAWN,
    ];
    if (terminalStatuses.includes(existing.status)) {
      throw new BadRequestException(`Offer in ${existing.status} status can no longer be updated`);
    }
    if (existing.status === OfferStatus.DRAFT && dto.status === OfferStatus.ACCEPTED) {
      throw new BadRequestException('A DRAFT offer must be sent before it can be accepted');
    }
    if (dto.status === OfferStatus.ACCEPTED && existing.expiresAt) {
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      if (new Date(existing.expiresAt) < todayStart) {
        throw new BadRequestException('Cannot accept an offer past its expiration date');
      }
    }
    if (dto.status === OfferStatus.DECLINED && !dto.declinedReason?.trim() && !dto.remarks?.trim()) {
      throw new BadRequestException('Please specify a reason when declining an offer');
    }
    if (dto.status === OfferStatus.WITHDRAWN && !dto.withdrawalReason?.trim() && !dto.remarks?.trim()) {
      throw new BadRequestException('Please specify a reason when withdrawing an offer');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const offer = await tx.offer.update({
        where: { id: offerId },
        data: {
          status: dto.status,
          ...(dto.status === OfferStatus.SENT && !existing.sentAt ? { sentAt: new Date() } : {}),
          ...(dto.status === OfferStatus.ACCEPTED || dto.status === OfferStatus.DECLINED
            ? { respondedAt: new Date() }
            : {}),
          ...(dto.status === OfferStatus.WITHDRAWN ? { withdrawnAt: new Date() } : {}),
          ...(dto.declinedReason ? { declinedReason: dto.declinedReason.trim() } : {}),
          ...(dto.withdrawalReason ? { withdrawalReason: dto.withdrawalReason.trim() } : {}),
          ...(dto.remarks ? { remarks: dto.remarks.trim() } : {}),
        },
        include: {
          candidate: { select: { id: true, firstName: true, lastName: true, email: true } },
          jobOpening: { select: { id: true, code: true, title: true } },
        },
      });

      if (dto.status === OfferStatus.SENT && existing.candidate.stage !== CandidateStage.OFFERED) {
        await tx.candidate.update({
          where: { id: existing.candidateId },
          data: { stage: CandidateStage.OFFERED },
        });
        if (existing.applicationId) {
          await tx.candidateApplication.update({
            where: { id: existing.applicationId },
            data: { stage: CandidateStage.OFFERED, stageUpdatedAt: new Date() },
          });
        }
        await tx.recruitmentStageHistory.create({
          data: {
            candidateId: existing.candidateId,
            applicationId: existing.applicationId,
            jobOpeningId: existing.jobOpeningId,
            fromStage: existing.candidate.stage,
            toStage: CandidateStage.OFFERED,
            changedByUserId: actor.userId,
            notes: `Offer ${existing.offerNumber || offerId} sent`,
          },
        });
      }

      await tx.recruitmentActivity.create({
        data: {
          candidateId: existing.candidateId,
          jobOpeningId: existing.jobOpeningId,
          applicationId: existing.applicationId,
          activityType: `OFFER_${dto.status}`,
          title: `Offer ${existing.offerNumber || ''} marked ${dto.status}`.trim(),
          description: dto.withdrawalReason || dto.declinedReason || dto.remarks || null,
          actorUserId: actor.userId,
        },
      });

      return offer;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFER_STATUS_UPDATED',
      entityType: 'Offer',
      entityId: offerId,
      beforeData: { status: existing.status },
      afterData: { status: updated.status },
    });
    return updated;
  }

  async generateOfferPdf(offerId: string, actor: AuthUserContext): Promise<{ buffer: Buffer; fileName: string }> {
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: {
        candidate: true,
        jobOpening: { include: { department: true, designation: true } },
        department: true,
        designation: true,
      },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    this.assertCandidateScope({ jobOpening: offer.jobOpening }, actor, PermissionAction.READ);

    const company = await this.prisma.companySetting.findFirst();
    const companyAddress = [
      company?.addressLine1,
      company?.city,
      company?.state,
      company?.postalCode,
    ]
      .filter(Boolean)
      .join(', ');

    const offerRef = offer.offerNumber || offer.id.slice(0, 8).toUpperCase();
    const buffer = await this.offerPdf.generateOfferPdf({
      companyName: company?.companyName || 'WorkforceOS India Pvt. Ltd.',
      companyAddress,
      companyEmail: company?.email,
      offerNumber: offerRef,
      issuedAt: offer.sentAt ?? offer.createdAt,
      expiresAt: offer.expiresAt,
      candidateName: `${offer.candidate.firstName} ${offer.candidate.lastName}`,
      candidateEmail: offer.candidate.email,
      candidatePhone: offer.candidate.phone,
      offeredPosition: offer.offeredPosition || offer.jobOpening.title,
      departmentName: offer.department?.name || offer.jobOpening.department.name,
      designationTitle: offer.designation?.title || offer.jobOpening.designation.title,
      employmentType: offer.jobOpening.employmentType,
      workLocation: offer.jobOpening.location,
      offeredAnnualCtc: offer.offeredAnnualCtc.toString(),
      proposedJoiningDate: offer.proposedJoiningDate,
      remarks: offer.remarks,
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'OFFER_LETTER_GENERATED',
      entityType: 'Offer',
      entityId: offerId,
    });

    return {
      buffer,
      fileName: `${offerRef}-${offer.candidate.firstName}-${offer.candidate.lastName}-Offer.pdf`.replace(/\s+/g, '_'),
    };
  }

  private async nextEmployeeCode(tx: Prisma.TransactionClient): Promise<string> {
    const employees = await tx.employee.findMany({ select: { employeeCode: true } });
    let maxNum = 0;
    for (const e of employees) {
      const m = /^WOS-(\d+)$/.exec(e.employeeCode);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    return `WOS-${String(maxNum + 1).padStart(4, '0')}`;
  }

  private async resolveUniqueWorkEmail(
    tx: Prisma.TransactionClient,
    candidate: { firstName: string; lastName: string },
    requested?: string,
  ): Promise<string> {
    if (requested?.trim()) {
      const clean = requested.trim().toLowerCase();
      const taken = await tx.user.findUnique({ where: { email: clean } });
      const empTaken = await tx.employee.findUnique({ where: { workEmail: clean } });
      if (taken || empTaken) {
        throw new ConflictException(`Work email ${clean} is already assigned to another account`);
      }
      return clean;
    }

    const baseLocal = `${candidate.firstName}.${candidate.lastName}`
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '');
    for (let idx = 0; idx < 100; idx++) {
      const candidateEmail =
        idx === 0 ? `${baseLocal}@workforceos.in` : `${baseLocal}${idx + 1}@workforceos.in`;
      const [u, emp] = await Promise.all([
        tx.user.findUnique({ where: { email: candidateEmail } }),
        tx.employee.findUnique({ where: { workEmail: candidateEmail } }),
      ]);
      if (!u && !emp) return candidateEmail;
    }
    return `${baseLocal}.${Date.now()}@workforceos.in`;
  }

  async convertToEmployee(candidateId: string, dto: ConvertCandidateDto, actor: AuthUserContext) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id: candidateId },
      include: {
        jobOpening: true,
        convertedEmployee: true,
        offers: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    this.assertCandidateScope(candidate, actor, PermissionAction.UPDATE);

    if (candidate.convertedEmployee) {
      throw new BadRequestException('Candidate has already been converted into an employee');
    }
    if (candidate.stage === CandidateStage.REJECTED || candidate.isArchived) {
      throw new BadRequestException('Cannot convert a rejected or archived candidate');
    }

    const acceptedOffer =
      candidate.offers.find((o) => o.status === OfferStatus.ACCEPTED) ??
      candidate.offers.find((o) => o.status === OfferStatus.SENT);

    const departmentId = dto.departmentId ?? acceptedOffer?.departmentId ?? candidate.jobOpening.departmentId;
    const designationId = dto.designationId ?? acceptedOffer?.designationId ?? candidate.jobOpening.designationId;

    const [dept, desig] = await Promise.all([
      this.prisma.department.findFirst({ where: { id: departmentId, deletedAt: null } }),
      this.prisma.designation.findFirst({ where: { id: designationId, deletedAt: null } }),
    ]);
    if (!dept) throw new BadRequestException('Target department not found');
    if (!desig) throw new BadRequestException('Target designation not found');

    if (dto.reportingManagerId) {
      const mgr = await this.prisma.employee.findFirst({
        where: { id: dto.reportingManagerId, deletedAt: null },
      });
      if (!mgr) throw new BadRequestException('Selected reporting manager not found');
    }

    const passwordHash = await bcrypt.hash('Workforce@123', 10);

    const employee = await this.prisma.$transaction(async (tx) => {
      // Double-check inside transaction for concurrency/idempotency protection
      const existingEmp = await tx.employee.findUnique({ where: { candidateId } });
      if (existingEmp) {
        throw new BadRequestException('Candidate has already been converted into an employee');
      }

      const employeeCode = dto.employeeCode?.trim()
        ? dto.employeeCode.trim().toUpperCase()
        : await this.nextEmployeeCode(tx);

      const codeTaken = await tx.employee.findUnique({ where: { employeeCode } });
      if (codeTaken) {
        throw new ConflictException(`Employee code ${employeeCode} is already in use`);
      }

      const workEmail = await this.resolveUniqueWorkEmail(tx, candidate, dto.workEmail);

      const empRole = await tx.role.findUnique({ where: { code: 'EMPLOYEE' } });
      if (!empRole) throw new BadRequestException('Default EMPLOYEE role not found');

      const user = await tx.user.create({
        data: {
          email: workEmail,
          passwordHash,
          status: UserStatus.ACTIVE,
          mustChangePassword: true,
          userRole: { create: { roleId: empRole.id } },
          notificationPref: { create: {} },
        },
      });

      const joiningDate = new Date(dto.joiningDate);
      const probationEnd = new Date(joiningDate);
      probationEnd.setUTCDate(probationEnd.getUTCDate() + 90);

      const emp = await tx.employee.create({
        data: {
          employeeCode,
          userId: user.id,
          candidateId: candidate.id,
          firstName: candidate.firstName,
          lastName: candidate.lastName,
          personalEmail: candidate.email,
          workEmail,
          phone: candidate.phone,
          joiningDate,
          employmentType: candidate.jobOpening.employmentType,
          employmentStatus: EmploymentStatus.PROBATION,
          departmentId,
          designationId,
          reportingManagerId: dto.reportingManagerId ?? null,
          workLocation: dto.workLocation.trim(),
          probationPeriodDays: 90,
        },
        include: {
          department: true,
          designation: true,
          reportingManager: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
      });

      await tx.employmentHistory.create({
        data: {
          employeeId: emp.id,
          effectiveDate: joiningDate,
          changeType: 'HIRED_FROM_CANDIDATE',
          departmentId: emp.departmentId,
          designationId: emp.designationId,
          managerId: emp.reportingManagerId,
          workLocation: emp.workLocation,
          status: EmploymentStatus.PROBATION,
          remarks: `Converted from candidate ${candidate.firstName} ${candidate.lastName} (${candidate.id})`,
          changedById: actor.userId,
        },
      });

      // Initialize current year leave balances from active policies
      const leaveYear = joiningDate.getUTCFullYear();
      const policies = await tx.leavePolicy.findMany({ where: { isActive: true } });
      for (const policy of policies) {
        if (policy.applicableGender) continue;
        await tx.leaveBalance.create({
          data: {
            employeeId: emp.id,
            leaveTypeId: policy.leaveTypeId,
            year: leaveYear,
            allocatedDays: policy.annualEntitlement,
            accruedDays: policy.annualEntitlement,
            availableDays: policy.annualEntitlement,
          },
        });
      }

      // Assign default shift if configured
      const defaultShift = await tx.shift.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
      if (defaultShift) {
        await tx.employeeShiftAssignment.create({
          data: {
            employeeId: emp.id,
            shiftId: defaultShift.id,
            effectiveFrom: joiningDate,
          },
        });
      }

      // Initialize salary assignment if an offer or annualCtc exists
      const annualCtcStr = dto.annualCtc || acceptedOffer?.offeredAnnualCtc.toString();
      if (annualCtcStr && Number(annualCtcStr) > 0) {
        const structure = await tx.salaryStructure.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        });
        if (structure) {
          const annual = Number(annualCtcStr);
          const monthly = Math.round((annual / 12) * 100) / 100;
          const basic = Math.round(monthly * 0.5 * 100) / 100;
          const hra = Math.round(basic * 0.4 * 100) / 100;
          const conv = 1600;
          const special = Math.max(0, Math.round((monthly - basic - hra - conv) * 100) / 100);
          await tx.employeeSalaryAssignment.create({
            data: {
              employeeId: emp.id,
              salaryStructureId: structure.id,
              effectiveFrom: joiningDate,
              annualCtc: new Prisma.Decimal(annual.toFixed(2)),
              monthlyGross: new Prisma.Decimal(monthly.toFixed(2)),
              revisionReason: `Initial Offer Compensation (${acceptedOffer?.offerNumber || 'Hiring'})`,
              taxRegime: 'NEW',
              pfApplicable: true,
              esiApplicable: monthly <= 21000,
              ptState: 'KA',
              componentSnapshot: {
                BASIC: basic.toFixed(2),
                HRA: hra.toFixed(2),
                CONVEYANCE: conv.toFixed(2),
                SPECIAL_ALLOWANCE: special.toFixed(2),
              },
              createdByUserId: actor.userId,
            },
          });
        }
      }

      const prevStage = candidate.stage;
      await tx.candidate.update({
        where: { id: candidate.id },
        data: { stage: CandidateStage.HIRED },
      });

      const app = await tx.candidateApplication.findUnique({
        where: {
          candidateId_jobOpeningId: {
            candidateId: candidate.id,
            jobOpeningId: acceptedOffer?.jobOpeningId ?? candidate.jobOpeningId,
          },
        },
      });
      if (app) {
        await tx.candidateApplication.update({
          where: { id: app.id },
          data: { stage: CandidateStage.HIRED, stageUpdatedAt: new Date() },
        });
      }

      await tx.recruitmentStageHistory.create({
        data: {
          candidateId: candidate.id,
          applicationId: app?.id ?? null,
          jobOpeningId: acceptedOffer?.jobOpeningId ?? candidate.jobOpeningId,
          fromStage: prevStage,
          toStage: CandidateStage.HIRED,
          changedByUserId: actor.userId,
          notes: `Converted into employee ${emp.employeeCode}`,
        },
      });

      await tx.onboardingProcess.create({
        data: {
          employeeId: emp.id,
          startDate: joiningDate,
          probationEndDate: probationEnd,
          tasks: {
            create: [
              { title: 'Collect Identity, PAN & Educational Documents', category: 'DOCUMENTS', sortOrder: 1 },
              { title: 'Issue Appointment Letter & NDA', category: 'CONTRACT', sortOrder: 2 },
              { title: 'Complete Bank & Statutory Details', category: 'PAYROLL', sortOrder: 3 },
              { title: 'Allocate Laptop & Access Card', category: 'ASSETS', sortOrder: 4 },
              { title: 'Acknowledge Company Policies', category: 'POLICY', sortOrder: 5 },
              { title: '90-Day Probation Confirmation Review', category: 'PROBATION', dueDate: probationEnd, sortOrder: 6 },
            ],
          },
        },
      });

      await tx.recruitmentActivity.create({
        data: {
          candidateId: candidate.id,
          jobOpeningId: candidate.jobOpeningId,
          applicationId: app?.id ?? null,
          activityType: 'CANDIDATE_CONVERTED',
          title: `${candidate.firstName} ${candidate.lastName} hired as ${emp.employeeCode}`,
          description: `Department: ${dept.name} · Designation: ${desig.title} · Onboarding initiated`,
          actorUserId: actor.userId,
          metadata: { employeeId: emp.id, employeeCode: emp.employeeCode },
        },
      });

      return emp;
    });

    if (employee.reportingManagerId) {
      const mgr = await this.prisma.employee.findUnique({
        where: { id: employee.reportingManagerId },
        select: { userId: true },
      });
      if (mgr?.userId) {
        await this.notifications
          .notify({
            userId: mgr.userId,
            category: 'ONBOARDING',
            title: `New hire joining your team: ${employee.firstName} ${employee.lastName}`,
            message: `${employee.firstName} ${employee.lastName} (${employee.employeeCode}) has been hired for ${desig.title} starting ${dto.joiningDate}.`,
            actionUrl: `/onboarding`,
            dedupeKey: `new-hire-${employee.id}`,
          })
          .catch((err) => this.logger.warn(`Manager notification failed: ${String(err)}`));
      }
    }

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'CANDIDATE_CONVERTED_TO_EMPLOYEE',
      entityType: 'Employee',
      entityId: employee.id,
      afterData: { candidateId, employeeCode: employee.employeeCode, departmentId, designationId },
    });

    return employee;
  }
}

@ApiTags('Candidates')
@ApiBearerAuth()
@Controller('candidates')
export class CandidatesController {
  constructor(private readonly service: CandidatesService) {}

  @Get()
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Search, filter, and sort candidates in recruitment pipeline' })
  findAll(@Query() query: CandidateQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Get('export/csv')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.EXPORT })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Export authorized candidates as CSV' })
  async exportCsv(
    @Query() query: CandidateQueryDto,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.service.exportCsv(query, actor);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="workforceos-candidates.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(Buffer.from(csv, 'utf8'));
  }

  @Get('offers')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List job offers with candidate and vacancy details' })
  listOffers(@Query() query: OfferQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.listOffers(query, actor);
  }

  @Get('offers/:offerId/pdf')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Download generated Offer Letter PDF' })
  async offerPdf(
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.service.generateOfferPdf(offerId, actor);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }

  @Patch('offers/:offerId')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Update job offer status (send, accept, decline, withdraw)' })
  updateOffer(
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: UpdateOfferStatusDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateOfferStatus(offerId, dto, actor);
  }

  @Get(':id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get full candidate profile with applications, stage history, interviews, and offers' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.findOne(id, actor);
  }

  @Post()
  @RequirePermissions({ module: 'candidates', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register a candidate with duplicate prevention' })
  create(@Body() dto: CreateCandidateDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update candidate profile, skills, qualifications, or notes' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Archive candidate record' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.archiveOrDelete(id, actor);
  }

  @Post(':id/applications')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Assign an existing candidate to an additional job opening' })
  assignJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignCandidateJobDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.assignToJob(id, dto, actor);
  }

  @Post(':id/resume')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_RESUME_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload candidate resume (PDF/DOCX, max 10 MB) to private storage' })
  uploadResume(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthUserContext,
  ) {
    if (!file) throw new BadRequestException('Resume file is required');
    return this.service.uploadResume(id, file, actor);
  }

  @Get(':id/resume-url')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Generate short-lived signed resume download URL' })
  getResumeUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('documentId') documentId: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.getResumeDownloadUrl(id, actor, documentId);
  }

  @Get(':id/documents/:docId/download')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Authenticated download of candidate document from private storage' })
  async downloadDoc(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.service.downloadDocumentStream(id, actor, docId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }

  @Patch(':id/stage')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Advance or reject candidate pipeline stage with full history tracking' })
  updateStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateStageDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateStage(id, dto, actor);
  }

  @Post(':id/stage')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Advance or reject candidate pipeline stage (POST alias)' })
  postStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateStageDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updateStage(id, dto, actor);
  }

  @Post(':id/offers')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Generate job offer for candidate' })
  createOffer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateOfferDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.createOffer(id, dto, actor);
  }

  @Post(':id/convert')
  @RequirePermissions({ module: 'employees', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Convert hired/selected candidate into Employee and launch Onboarding' })
  convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertCandidateDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.convertToEmployee(id, dto, actor);
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [CandidatesController],
  providers: [CandidatesService, OfferPdfService],
  exports: [CandidatesService, OfferPdfService],
})
export class CandidatesModule {}
