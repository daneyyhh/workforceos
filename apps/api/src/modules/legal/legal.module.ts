import {
  BadRequestException,
  Body,
  Controller,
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
  Req,
  Res,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  CookieConsentStatus,
  DataSubjectRequestStatus,
  DataSubjectRequestType,
  LegalDocumentType,
  PermissionAction,
  Prisma,
} from '@prisma/client';
import { SYSTEM_ROLES } from '@workforceos/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Request, Response } from 'express';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  CurrentUser,
  Public,
  RequirePermissions,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export interface CookieCatalogItem {
  name: string;
  category: 'ESSENTIAL' | 'AUTHENTICATION' | 'FUNCTIONAL' | 'ANALYTICS' | 'MARKETING';
  provider: string;
  purpose: string;
  duration: string;
  requiresConsent: boolean;
  httpOnly: boolean;
  activeByDefault: boolean;
}

export const WORKFORCEOS_COOKIE_CATALOG: CookieCatalogItem[] = [
  {
    name: 'wos_cookie_consent',
    category: 'ESSENTIAL',
    provider: 'WorkforceOS (First-Party)',
    purpose: 'Stores your explicit cookie consent preferences and policy version so banner choices persist.',
    duration: '365 days',
    requiresConsent: false,
    httpOnly: false,
    activeByDefault: true,
  },
  {
    name: 'wos_visitor_id',
    category: 'ESSENTIAL',
    provider: 'WorkforceOS (First-Party)',
    purpose: 'Anonymous random preference token used solely to sync unauthenticated cookie choices with PostgreSQL.',
    duration: '365 days',
    requiresConsent: false,
    httpOnly: true,
    activeByDefault: true,
  },
  {
    name: 'wos_access_token',
    category: 'AUTHENTICATION',
    provider: 'WorkforceOS Auth Service',
    purpose: 'Signed HttpOnly JWT session access token validating identity and four-role RBAC permissions.',
    duration: '15 minutes (or Session when "Keep me signed in" is unchecked)',
    requiresConsent: false,
    httpOnly: true,
    activeByDefault: true,
  },
  {
    name: 'wos_refresh_token',
    category: 'AUTHENTICATION',
    provider: 'WorkforceOS Auth Service',
    purpose: 'HttpOnly refresh credential allowing secure token rotation until explicit logout or expiry.',
    duration: '30 days (or Session when "Keep me signed in" is unchecked)',
    requiresConsent: false,
    httpOnly: true,
    activeByDefault: true,
  },
  {
    name: 'wos_ui_prefs',
    category: 'FUNCTIONAL',
    provider: 'WorkforceOS Web UI',
    purpose: 'Remembers optional interface layout choices such as compact density or sidebar collapse.',
    duration: '180 days (Deleted immediately on withdrawal)',
    requiresConsent: true,
    httpOnly: false,
    activeByDefault: false,
  },
  {
    name: 'wos_analytics_optin',
    category: 'ANALYTICS',
    provider: 'WorkforceOS Internal Diagnostics',
    purpose: 'First-party page latency and navigation reliability counter; strictly disabled unless opted in.',
    duration: '180 days (Deleted immediately on withdrawal)',
    requiresConsent: true,
    httpOnly: false,
    activeByDefault: false,
  },
  {
    name: 'None Deployed (Ad / Marketing Trackers Blocked)',
    category: 'MARKETING',
    provider: 'Not Used',
    purpose: 'WorkforceOS deploys zero advertising, behavioural profiling, or cross-site marketing cookies.',
    duration: 'N/A',
    requiresConsent: true,
    httpOnly: false,
    activeByDefault: false,
  },
];

const SLUG_TO_DOC_TYPE: Record<string, LegalDocumentType> = {
  privacy: LegalDocumentType.PRIVACY_POLICY,
  'privacy-policy': LegalDocumentType.PRIVACY_POLICY,
  PRIVACY_POLICY: LegalDocumentType.PRIVACY_POLICY,
  cookies: LegalDocumentType.COOKIE_POLICY,
  'cookie-policy': LegalDocumentType.COOKIE_POLICY,
  COOKIE_POLICY: LegalDocumentType.COOKIE_POLICY,
  terms: LegalDocumentType.TERMS_CONDITIONS,
  'terms-and-conditions': LegalDocumentType.TERMS_CONDITIONS,
  TERMS_CONDITIONS: LegalDocumentType.TERMS_CONDITIONS,
  'employee-privacy': LegalDocumentType.EMPLOYEE_PRIVACY_NOTICE,
  EMPLOYEE_PRIVACY_NOTICE: LegalDocumentType.EMPLOYEE_PRIVACY_NOTICE,
  dpa: LegalDocumentType.DPA,
  DPA: LegalDocumentType.DPA,
  retention: LegalDocumentType.DATA_RETENTION_POLICY,
  'data-retention': LegalDocumentType.DATA_RETENTION_POLICY,
  DATA_RETENTION_POLICY: LegalDocumentType.DATA_RETENTION_POLICY,
};

export function resolveLegalDocumentType(raw: string): LegalDocumentType {
  const normalized = SLUG_TO_DOC_TYPE[raw] ?? SLUG_TO_DOC_TYPE[raw.toLowerCase()];
  if (!normalized) {
    throw new NotFoundException(`Unknown legal document identifier: ${raw}`);
  }
  return normalized;
}

export function normalizeCookiePreferencesInput(input: {
  action?: string;
  functional?: boolean;
  analytics?: boolean;
  marketing?: boolean;
}) {
  const action = (input.action || 'CUSTOM').toUpperCase();
  if (action === 'ACCEPT_ALL') {
    return {
      essential: true,
      functional: true,
      analytics: true,
      marketing: true,
      consentStatus: CookieConsentStatus.ALL_ACCEPTED,
      withdrawn: false,
    };
  }
  if (action === 'REJECT_OPTIONAL') {
    return {
      essential: true,
      functional: false,
      analytics: false,
      marketing: false,
      consentStatus: CookieConsentStatus.ESSENTIAL_ONLY,
      withdrawn: false,
    };
  }
  if (action === 'WITHDRAW_OPTIONAL') {
    return {
      essential: true,
      functional: false,
      analytics: false,
      marketing: false,
      consentStatus: CookieConsentStatus.WITHDRAWN,
      withdrawn: true,
    };
  }

  const functional = Boolean(input.functional);
  const analytics = Boolean(input.analytics);
  const marketing = Boolean(input.marketing);
  const anyOptional = functional || analytics || marketing;
  return {
    essential: true,
    functional,
    analytics,
    marketing,
    consentStatus: anyOptional ? CookieConsentStatus.CUSTOM : CookieConsentStatus.ESSENTIAL_ONLY,
    withdrawn: !anyOptional,
  };
}

function maskStringTail(value: string | null | undefined, keepLast = 4): string | null {
  if (!value) return null;
  if (value.length <= keepLast) return '*'.repeat(value.length);
  return `${'*'.repeat(Math.max(4, value.length - keepLast))}${value.slice(-keepLast)}`;
}

export class UpdateCookiePreferenceDto {
  @ApiPropertyOptional({ enum: ['ACCEPT_ALL', 'REJECT_OPTIONAL', 'CUSTOM', 'WITHDRAW_OPTIONAL'] })
  @IsOptional()
  @IsIn(['ACCEPT_ALL', 'REJECT_OPTIONAL', 'CUSTOM', 'WITHDRAW_OPTIONAL'])
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  functional?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  analytics?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  marketing?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  visitorToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  policyVersion?: string;
}

export class RecordLegalConsentDto {
  @ApiProperty({ enum: LegalDocumentType })
  @IsEnum(LegalDocumentType)
  documentType!: LegalDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  version?: string;

  @ApiProperty({ description: 'true to accept, false to withdraw consent' })
  @IsBoolean()
  accepted!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  consentMethod?: string;
}

export class CreateDataSubjectRequestDto {
  @ApiProperty({ enum: DataSubjectRequestType })
  @IsEnum(DataSubjectRequestType)
  requestType!: DataSubjectRequestType;

  @ApiProperty({ minLength: 10, maxLength: 1500 })
  @IsString()
  @MinLength(10)
  @MaxLength(1500)
  description!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetFields?: string[];

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  justification?: string;
}

export class ReviewDataSubjectRequestDto {
  @ApiProperty({ enum: DataSubjectRequestStatus })
  @IsEnum(DataSubjectRequestStatus)
  status!: DataSubjectRequestStatus;

  @ApiProperty({ minLength: 5, maxLength: 1500 })
  @IsString()
  @MinLength(5)
  @MaxLength(1500)
  resolutionNotes!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  retentionExceptionReason?: string;
}

export class PublishLegalVersionDto {
  @ApiProperty({ example: '2.1' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  version!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(600)
  summaryOfChanges!: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  effectiveDate!: string;

  @ApiProperty({ type: 'array' })
  @IsArray()
  sections!: Array<{
    id: string;
    heading: string;
    summary?: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
}

export class UpdateRetentionRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(240)
  retentionMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(240)
  legalBasis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  disposalMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  statutoryReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDeletableOnRequest?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;
}

export class RequestQueryDto {
  @IsOptional()
  @IsEnum(DataSubjectRequestStatus)
  status?: DataSubjectRequestStatus;

  @IsOptional()
  @IsEnum(DataSubjectRequestType)
  requestType?: DataSubjectRequestType;
}

@Injectable()
export class LegalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly jwt?: JwtService,
  ) {}

  resolveOptionalUser(req: Request): AuthUserContext | null {
    try {
      const authHeader = req.headers.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const cookieToken = req.cookies?.['wos_access_token'] as string | undefined;
      const token = bearerToken || cookieToken;
      if (!token || !this.jwt) return null;
      const payload = this.jwt.verify<{
        sub?: string;
        userId?: string;
        email?: string;
        employeeId?: string | null;
        roles?: string[];
      }>(token);
      const userId = payload.userId || payload.sub;
      if (!userId) return null;
      return {
        userId,
        email: payload.email || '',
        employeeId: payload.employeeId ?? null,
        departmentId: null,
        teamId: null,
        roles: payload.roles ?? [],
        permissions: {},
      };
    } catch {
      return null;
    }
  }

  async getOverview() {
    const [company, documents, retentionRules] = await Promise.all([
      this.prisma.companySetting.findFirst({
        select: {
          companyName: true,
          legalName: true,
          email: true,
          city: true,
          state: true,
          country: true,
          website: true,
        },
      }),
      this.prisma.legalDocument.findMany({
        orderBy: { displayOrder: 'asc' },
        include: {
          versions: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              version: true,
              title: true,
              summaryOfChanges: true,
              effectiveDate: true,
              isCurrent: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.dataRetentionRule.findMany({
        orderBy: { retentionMonths: 'desc' },
      }),
    ]);

    return {
      company: company ?? {
        companyName: 'WorkforceOS India Pvt. Ltd.',
        legalName: 'WorkforceOS India Private Limited',
        email: 'privacy@workforceos.in',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        website: null,
      },
      privacyEmail: 'privacy@workforceos.in',
      dpoTitle: 'Data Protection Officer & HR Compliance Lead',
      documents,
      retentionRules,
      cookieInventory: WORKFORCEOS_COOKIE_CATALOG,
    };
  }

  async listDocuments() {
    return this.prisma.legalDocument.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        versions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            version: true,
            title: true,
            summaryOfChanges: true,
            effectiveDate: true,
            isCurrent: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getDocument(typeOrSlug: string, requestedVersion?: string) {
    const docType = resolveLegalDocumentType(typeOrSlug);
    const doc = await this.prisma.legalDocument.findUnique({
      where: { type: docType },
      include: {
        versions: {
          orderBy: { createdAt: 'desc' },
          include: {
            publishedBy: {
              select: {
                id: true,
                email: true,
                employee: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    });
    if (!doc) {
      throw new NotFoundException(`Legal document ${docType} not found`);
    }

    const activeVersion = requestedVersion
      ? doc.versions.find((v) => v.version === requestedVersion)
      : doc.versions.find((v) => v.isCurrent) ?? doc.versions[0];

    if (!activeVersion) {
      throw new NotFoundException(`Version "${requestedVersion}" not found for ${doc.title}`);
    }

    const company = await this.prisma.companySetting.findFirst({
      select: { companyName: true, legalName: true, email: true, city: true, state: true, country: true },
    });

    return {
      document: {
        id: doc.id,
        type: doc.type,
        slug: doc.slug,
        title: doc.title,
        subtitle: doc.subtitle,
        ownerTitle: doc.ownerTitle,
        contactEmail: doc.contactEmail,
        requiresConsent: doc.requiresConsent,
        currentVersion: doc.currentVersion,
        effectiveDate: doc.effectiveDate,
      },
      selectedVersion: activeVersion,
      versionHistory: doc.versions.map((v) => ({
        id: v.id,
        version: v.version,
        title: v.title,
        summaryOfChanges: v.summaryOfChanges,
        effectiveDate: v.effectiveDate,
        isCurrent: v.isCurrent,
        createdAt: v.createdAt,
        publishedByName: v.publishedBy?.employee
          ? `${v.publishedBy.employee.firstName} ${v.publishedBy.employee.lastName}`
          : v.publishedBy?.email ?? 'WorkforceOS Governance',
      })),
      company,
      cookieInventory: docType === LegalDocumentType.COOKIE_POLICY ? WORKFORCEOS_COOKIE_CATALOG : undefined,
      retentionRules:
        docType === LegalDocumentType.DATA_RETENTION_POLICY
          ? await this.prisma.dataRetentionRule.findMany({ orderBy: { retentionMonths: 'desc' } })
          : undefined,
    };
  }

  async publishVersion(
    typeOrSlug: string,
    dto: PublishLegalVersionDto,
    actor: AuthUserContext,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can publish new legal policy versions.');
    }
    const docType = resolveLegalDocumentType(typeOrSlug);
    const doc = await this.prisma.legalDocument.findUnique({ where: { type: docType } });
    if (!doc) throw new NotFoundException('Legal document not found');

    const duplicate = await this.prisma.legalDocumentVersion.findUnique({
      where: { documentId_version: { documentId: doc.id, version: dto.version.trim() } },
    });
    if (duplicate) {
      throw new BadRequestException(`Version ${dto.version} already exists for ${doc.title}`);
    }

    const effectiveDate = new Date(dto.effectiveDate);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.legalDocumentVersion.updateMany({
        where: { documentId: doc.id, isCurrent: true },
        data: { isCurrent: false },
      });
      const version = await tx.legalDocumentVersion.create({
        data: {
          documentId: doc.id,
          version: dto.version.trim(),
          title: dto.title.trim(),
          summaryOfChanges: dto.summaryOfChanges.trim(),
          sections: dto.sections as unknown as Prisma.InputJsonValue,
          effectiveDate,
          isCurrent: true,
          publishedByUserId: actor.userId,
        },
      });
      await tx.legalDocument.update({
        where: { id: doc.id },
        data: {
          currentVersion: dto.version.trim(),
          effectiveDate,
        },
      });
      return version;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'LEGAL_DOCUMENT_VERSION_PUBLISHED',
      entityType: 'LegalDocumentVersion',
      entityId: created.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      afterData: {
        documentType: doc.type,
        version: created.version,
        effectiveDate: created.effectiveDate,
        summaryOfChanges: created.summaryOfChanges,
      },
    });

    return created;
  }

  async getRetentionRules() {
    return this.prisma.dataRetentionRule.findMany({
      orderBy: { retentionMonths: 'desc' },
    });
  }

  async updateRetentionRule(
    id: string,
    dto: UpdateRetentionRuleDto,
    actor: AuthUserContext,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can modify data retention rules.');
    }
    const existing = await this.prisma.dataRetentionRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Data retention rule not found');

    const updated = await this.prisma.dataRetentionRule.update({
      where: { id },
      data: {
        ...(dto.retentionMonths !== undefined ? { retentionMonths: dto.retentionMonths } : {}),
        ...(dto.legalBasis !== undefined ? { legalBasis: dto.legalBasis.trim() } : {}),
        ...(dto.disposalMethod !== undefined ? { disposalMethod: dto.disposalMethod.trim() } : {}),
        ...(dto.statutoryReference !== undefined ? { statutoryReference: dto.statutoryReference.trim() } : {}),
        ...(dto.isDeletableOnRequest !== undefined ? { isDeletableOnRequest: dto.isDeletableOnRequest } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DATA_RETENTION_RULE_UPDATED',
      entityType: 'DataRetentionRule',
      entityId: id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      beforeData: existing,
      afterData: updated,
    });

    return updated;
  }

  async getCookiePreferences(req: Request, visitorTokenParam?: string) {
    const user = this.resolveOptionalUser(req);
    const visitorToken =
      visitorTokenParam || (req.cookies?.['wos_visitor_id'] as string | undefined) || undefined;

    let record = user
      ? await this.prisma.cookiePreference.findUnique({ where: { userId: user.userId } })
      : null;

    if (!record && visitorToken) {
      record = await this.prisma.cookiePreference.findUnique({ where: { visitorToken } });
    }

    if (!record) {
      return {
        essential: true,
        functional: false,
        analytics: false,
        marketing: false,
        consentStatus: CookieConsentStatus.UNDECIDED,
        policyVersion: '2.0',
        consentedAt: null,
        withdrawnAt: null,
        decided: false,
        nonEssentialActive: false,
      };
    }

    const decided = record.consentStatus !== CookieConsentStatus.UNDECIDED;
    return {
      id: record.id,
      visitorToken: record.visitorToken,
      essential: true,
      functional: record.functional,
      analytics: record.analytics,
      marketing: record.marketing,
      consentStatus: record.consentStatus,
      policyVersion: record.policyVersion,
      consentedAt: record.consentedAt,
      withdrawnAt: record.withdrawnAt,
      decided,
      nonEssentialActive: record.functional || record.analytics || record.marketing,
    };
  }

  async saveCookiePreferences(
    dto: UpdateCookiePreferenceDto,
    req: Request,
    res: Response,
  ) {
    const user = this.resolveOptionalUser(req);
    const normalized = normalizeCookiePreferencesInput(dto);
    const policyVersion = dto.policyVersion?.trim() || '2.0';
    const existingVisitorToken =
      dto.visitorToken || (req.cookies?.['wos_visitor_id'] as string | undefined);
    const visitorToken = existingVisitorToken || crypto.randomUUID();
    const now = new Date();

    const dataPayload = {
      essential: true,
      functional: normalized.functional,
      analytics: normalized.analytics,
      marketing: normalized.marketing,
      consentStatus: normalized.consentStatus,
      policyVersion,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers['user-agent'] || '').slice(0, 500) || null,
      consentedAt: normalized.withdrawn ? undefined : now,
      withdrawnAt: normalized.withdrawn ? now : null,
    };

    let saved;
    if (user) {
      saved = await this.prisma.cookiePreference.upsert({
        where: { userId: user.userId },
        update: {
          ...dataPayload,
          ...(dataPayload.consentedAt ? {} : {}),
        },
        create: {
          userId: user.userId,
          ...dataPayload,
          consentedAt: now,
        },
      });
    } else {
      saved = await this.prisma.cookiePreference.upsert({
        where: { visitorToken },
        update: dataPayload,
        create: {
          visitorToken,
          ...dataPayload,
          consentedAt: now,
        },
      });
    }

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('wos_visitor_id', visitorToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 365 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.cookie(
      'wos_cookie_consent',
      JSON.stringify({
        v: policyVersion,
        status: saved.consentStatus,
        essential: true,
        functional: saved.functional,
        analytics: saved.analytics,
        marketing: saved.marketing,
        updatedAt: now.toISOString(),
      }),
      {
        httpOnly: false,
        sameSite: 'lax',
        secure: isProd,
        maxAge: 365 * 24 * 60 * 60 * 1000,
        path: '/',
      },
    );

    if (user) {
      await this.auditLogs.log({
        actorUserId: user.userId,
        actorEmail: user.email,
        action:
          saved.consentStatus === CookieConsentStatus.WITHDRAWN
            ? 'COOKIE_CONSENT_WITHDRAWN'
            : 'COOKIE_PREFERENCES_SAVED',
        entityType: 'CookiePreference',
        entityId: saved.id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        afterData: {
          consentStatus: saved.consentStatus,
          functional: saved.functional,
          analytics: saved.analytics,
          marketing: saved.marketing,
        },
      });
    }

    return {
      id: saved.id,
      visitorToken,
      essential: true,
      functional: saved.functional,
      analytics: saved.analytics,
      marketing: saved.marketing,
      consentStatus: saved.consentStatus,
      policyVersion: saved.policyVersion,
      consentedAt: saved.consentedAt,
      withdrawnAt: saved.withdrawnAt,
      decided: saved.consentStatus !== CookieConsentStatus.UNDECIDED,
      nonEssentialActive: saved.functional || saved.analytics || saved.marketing,
    };
  }

  async getMyConsents(actor: AuthUserContext) {
    const [documents, records] = await Promise.all([
      this.prisma.legalDocument.findMany({
        orderBy: { displayOrder: 'asc' },
        select: {
          id: true,
          type: true,
          slug: true,
          title: true,
          requiresConsent: true,
          currentVersion: true,
          effectiveDate: true,
        },
      }),
      this.prisma.legalConsent.findMany({
        where: { userId: actor.userId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const statusByDocument = documents.map((doc) => {
      const latestForDoc = records.find((r) => r.documentType === doc.type);
      return {
        documentType: doc.type,
        slug: doc.slug,
        title: doc.title,
        requiresConsent: doc.requiresConsent,
        currentVersion: doc.currentVersion,
        acceptedCurrentVersion: Boolean(
          latestForDoc &&
            latestForDoc.accepted &&
            !latestForDoc.withdrawnAt &&
            latestForDoc.version === doc.currentVersion,
        ),
        latestStatus: latestForDoc
          ? latestForDoc.accepted && !latestForDoc.withdrawnAt
            ? 'ACCEPTED'
            : 'WITHDRAWN'
          : 'PENDING',
        lastActionAt: latestForDoc?.withdrawnAt ?? latestForDoc?.consentedAt ?? null,
        lastVersionConsented: latestForDoc?.version ?? null,
      };
    });

    return {
      summary: statusByDocument,
      history: records.slice(0, 50),
    };
  }

  async recordConsent(
    dto: RecordLegalConsentDto,
    actor: AuthUserContext,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const doc = await this.prisma.legalDocument.findUnique({
      where: { type: dto.documentType },
      include: {
        versions: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!doc) throw new NotFoundException('Legal document not found');

    const targetVersion = dto.version
      ? doc.versions.find((v) => v.version === dto.version)
      : doc.versions.find((v) => v.isCurrent) ?? doc.versions[0];

    if (!targetVersion) {
      throw new NotFoundException(`Version not found for ${doc.title}`);
    }

    const now = new Date();
    const consent = await this.prisma.legalConsent.create({
      data: {
        userId: actor.userId,
        documentId: doc.id,
        documentVersionId: targetVersion.id,
        documentType: doc.type,
        version: targetVersion.version,
        accepted: dto.accepted,
        consentMethod: dto.consentMethod || 'PORTAL_EXPLICIT',
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent?.slice(0, 500) ?? null,
        consentedAt: now,
        withdrawnAt: dto.accepted ? null : now,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: dto.accepted ? 'LEGAL_CONSENT_ACCEPTED' : 'LEGAL_CONSENT_WITHDRAWN',
      entityType: 'LegalConsent',
      entityId: consent.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      afterData: {
        documentType: doc.type,
        version: targetVersion.version,
        accepted: consent.accepted,
      },
    });

    return consent;
  }

  async listRequests(actor: AuthUserContext, query: RequestQueryDto) {
    const admin = isHrAdmin(actor);
    const where: Prisma.DataSubjectRequestWhereInput = {
      ...(admin ? {} : { userId: actor.userId }),
      ...(query.status ? { status: query.status } : {}),
      ...(query.requestType ? { requestType: query.requestType } : {}),
    };

    const items = await this.prisma.dataSubjectRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            employee: {
              select: {
                id: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                department: { select: { name: true } },
              },
            },
          },
        },
        reviewedBy: {
          select: {
            id: true,
            email: true,
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    return items.map((item) => ({
      ...item,
      requesterName: item.user?.employee
        ? `${item.user.employee.firstName} ${item.user.employee.lastName}`
        : item.user?.email,
      requesterCode: item.user?.employee?.employeeCode ?? null,
      requesterDepartment: item.user?.employee?.department?.name ?? null,
      reviewerName: item.reviewedBy?.employee
        ? `${item.reviewedBy.employee.firstName} ${item.reviewedBy.employee.lastName}`
        : item.reviewedBy?.email ?? null,
    }));
  }

  async createRequest(
    dto: CreateDataSubjectRequestDto,
    actor: AuthUserContext,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const count = await this.prisma.dataSubjectRequest.count();
    const requestNumber = `DSR-${String(count + 1).padStart(4, '0')}`;
    const dueByDate = new Date();
    dueByDate.setDate(dueByDate.getDate() + 30);

    const created = await this.prisma.dataSubjectRequest.create({
      data: {
        requestNumber,
        userId: actor.userId,
        employeeId: actor.employeeId,
        requestType: dto.requestType,
        status: DataSubjectRequestStatus.SUBMITTED,
        targetFields: dto.targetFields ? (dto.targetFields as Prisma.InputJsonValue) : Prisma.JsonNull,
        description: dto.description.trim(),
        justification: dto.justification?.trim() ?? null,
        dueByDate,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DATA_SUBJECT_REQUEST_SUBMITTED',
      entityType: 'DataSubjectRequest',
      entityId: created.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      afterData: {
        requestNumber: created.requestNumber,
        requestType: created.requestType,
        status: created.status,
      },
    });

    if (this.notifications) {
      const hrAdmins = await this.prisma.user.findMany({
        where: { userRole: { role: { code: SYSTEM_ROLES.HR_ADMIN } } },
        select: { id: true },
      });
      await Promise.all(
        hrAdmins.map((admin) =>
          this.notifications!.notify({
            userId: admin.id,
            category: 'PRIVACY_COMPLIANCE',
            title: `New Privacy ${dto.requestType} Request (${created.requestNumber})`,
            message: `${actor.email} submitted a ${dto.requestType} request (${created.requestNumber}). Review inside Legal & Privacy Requests.`,
            actionUrl: '/legal/requests',
            dedupeKey: `dsr-create-${created.id}-${admin.id}`,
          }),
        ),
      );
    }

    return created;
  }

  private async buildPersonalDataSnapshot(userId: string) {
    const [user, consents, cookiePref, requests] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          userRole: { select: { role: { select: { code: true, name: true } } } },
          employee: {
            include: {
              department: { select: { name: true, code: true } },
              designation: { select: { title: true } },
              contacts: { select: { contactType: true, name: true, relationship: true, phone: true, email: true } },
              leaveBalances: { select: { year: true, allocatedDays: true, usedDays: true, pendingDays: true } },
              payslips: {
                orderBy: { generatedAt: 'desc' },
                take: 12,
                select: {
                  payslipNumber: true,
                  month: true,
                  year: true,
                  grossEarnings: true,
                  totalDeductions: true,
                  netSalary: true,
                  generatedAt: true,
                },
              },
              attendanceRecords: {
                orderBy: { attendanceDate: 'desc' },
                take: 30,
                select: {
                  attendanceDate: true,
                  status: true,
                  checkInAt: true,
                  checkOutAt: true,
                  workedMinutes: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.legalConsent.findMany({
        where: { userId },
        orderBy: { consentedAt: 'desc' },
        select: { documentType: true, version: true, accepted: true, consentedAt: true, withdrawnAt: true },
      }),
      this.prisma.cookiePreference.findUnique({
        where: { userId },
        select: {
          consentStatus: true,
          essential: true,
          functional: true,
          analytics: true,
          marketing: true,
          policyVersion: true,
          consentedAt: true,
          withdrawnAt: true,
        },
      }),
      this.prisma.dataSubjectRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { requestNumber: true, requestType: true, status: true, createdAt: true },
      }),
    ]);

    const emp = user?.employee;
    return {
      generatedAt: new Date().toISOString(),
      format: 'WorkforceOS-Personal-Data-Export-v1',
      account: user
        ? {
            id: user.id,
            email: user.email,
            status: user.status,
            role: user.userRole?.role?.name ?? null,
            lastLoginAt: user.lastLoginAt,
            createdAt: user.createdAt,
          }
        : null,
      employeeProfile: emp
        ? {
            employeeCode: emp.employeeCode,
            fullName: `${emp.firstName} ${emp.lastName}`,
            workEmail: emp.workEmail,
            personalEmail: emp.personalEmail,
            phone: emp.phone,
            dateOfBirth: emp.dateOfBirth,
            joiningDate: emp.joiningDate,
            employmentType: emp.employmentType,
            employmentStatus: emp.employmentStatus,
            workLocation: emp.workLocation,
            department: emp.department?.name ?? null,
            designation: emp.designation?.title ?? null,
            bankName: emp.bankName,
            maskedBankAccount: maskStringTail(emp.bankAccountNumber),
            maskedPan: maskStringTail(emp.panNumber, 4),
            uanNumber: emp.uanNumber,
            contacts: emp.contacts,
            leaveBalances: emp.leaveBalances,
            recentPayslips: emp.payslips.map((p) => ({
              payslipNumber: p.payslipNumber,
              period: `${p.year}-${String(p.month).padStart(2, '0')}`,
              grossEarnings: p.grossEarnings.toString(),
              totalDeductions: p.totalDeductions.toString(),
              netSalary: p.netSalary.toString(),
            })),
            recentAttendanceCount: emp.attendanceRecords.length,
          }
        : null,
      legalConsents: consents,
      cookiePreference: cookiePref,
      previousDataSubjectRequests: requests,
    };
  }

  async reviewRequest(
    id: string,
    dto: ReviewDataSubjectRequestDto,
    actor: AuthUserContext,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (!isHrAdmin(actor)) {
      throw new ForbiddenException('Only HR Admin can review or fulfill Data Subject Requests.');
    }
    const existing = await this.prisma.dataSubjectRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Data Subject Request not found');

    let exportedDataSnapshot: Prisma.InputJsonValue | undefined;
    let retentionReason = dto.retentionExceptionReason?.trim() || null;

    if (
      existing.requestType === DataSubjectRequestType.ACCESS &&
      dto.status === DataSubjectRequestStatus.COMPLETED
    ) {
      exportedDataSnapshot = (await this.buildPersonalDataSnapshot(
        existing.userId,
      )) as unknown as Prisma.InputJsonValue;
    }

    if (
      existing.requestType === DataSubjectRequestType.DELETION &&
      (dto.status === DataSubjectRequestStatus.PARTIALLY_FULFILLED ||
        dto.status === DataSubjectRequestStatus.REJECTED) &&
      !retentionReason
    ) {
      retentionReason =
        'Statutory Indian payroll, Income Tax, EPF, ESIC, and security AuditLog records are retained for mandatory durations under the Data Retention Policy (8 Years Payroll/Tax, 7 Years Audit Logs).';
    }

    if (
      existing.requestType === DataSubjectRequestType.DELETION &&
      (dto.status === DataSubjectRequestStatus.COMPLETED ||
        dto.status === DataSubjectRequestStatus.PARTIALLY_FULFILLED)
    ) {
      // Purge optional cookie preferences and mark optional consents withdrawn
      await this.prisma.cookiePreference.updateMany({
        where: { userId: existing.userId },
        data: {
          functional: false,
          analytics: false,
          marketing: false,
          consentStatus: CookieConsentStatus.WITHDRAWN,
          withdrawnAt: new Date(),
        },
      });
    }

    const updated = await this.prisma.dataSubjectRequest.update({
      where: { id },
      data: {
        status: dto.status,
        resolutionNotes: dto.resolutionNotes.trim(),
        retentionExceptionReason: retentionReason,
        ...(exportedDataSnapshot ? { exportedDataSnapshot } : {}),
        reviewedByUserId: actor.userId,
        reviewedAt: new Date(),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DATA_SUBJECT_REQUEST_REVIEWED',
      entityType: 'DataSubjectRequest',
      entityId: id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      beforeData: { status: existing.status },
      afterData: {
        requestNumber: existing.requestNumber,
        status: updated.status,
        resolutionNotes: updated.resolutionNotes,
        hasExportedSnapshot: Boolean(updated.exportedDataSnapshot),
      },
    });

    if (this.notifications) {
      await this.notifications.notify({
        userId: existing.userId,
        category: 'PRIVACY_COMPLIANCE',
        title: `Privacy Request ${existing.requestNumber} Updated: ${dto.status}`,
        message: dto.resolutionNotes.trim(),
        actionUrl: '/legal/requests',
        dedupeKey: `dsr-review-${id}-${dto.status}-${Date.now()}`,
      });
    }

    return updated;
  }
}

@ApiTags('Legal & Privacy')
@Controller('legal')
export class LegalController {
  constructor(private readonly service: LegalService) {}

  @Public()
  @Get('overview')
  @ApiOperation({ summary: 'Get public Legal & Privacy hub overview, docs, cookie catalog, and retention schedule' })
  getOverview() {
    return this.service.getOverview();
  }

  @Public()
  @Get('documents')
  @ApiOperation({ summary: 'List all Legal & Privacy documents and version history summaries' })
  listDocuments() {
    return this.service.listDocuments();
  }

  @Public()
  @Get('documents/:typeOrSlug')
  @ApiOperation({ summary: 'Read a specific Legal & Privacy document by type or slug, with optional historical version' })
  getDocument(@Param('typeOrSlug') typeOrSlug: string, @Query('version') version?: string) {
    return this.service.getDocument(typeOrSlug, version);
  }

  @Post('documents/:typeOrSlug/versions')
  @ApiBearerAuth()
  @RequirePermissions({ module: 'legal', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Publish a new version of a Legal & Privacy document (HR Admin only)' })
  publishVersion(
    @Param('typeOrSlug') typeOrSlug: string,
    @Body() dto: PublishLegalVersionDto,
    @CurrentUser() actor: AuthUserContext,
    @Req() req: Request,
  ) {
    return this.service.publishVersion(typeOrSlug, dto, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Public()
  @Get('retention-rules')
  @ApiOperation({ summary: 'Get the category-by-category Data Retention Policy schedule' })
  getRetentionRules() {
    return this.service.getRetentionRules();
  }

  @Patch('retention-rules/:id')
  @ApiBearerAuth()
  @RequirePermissions({ module: 'legal', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update a Data Retention Policy rule (HR Admin only)' })
  updateRetentionRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRetentionRuleDto,
    @CurrentUser() actor: AuthUserContext,
    @Req() req: Request,
  ) {
    return this.service.updateRetentionRule(id, dto, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Public()
  @Get('cookie-preferences')
  @ApiOperation({ summary: 'Get saved Cookie Preference state (strictly optional OFF by default)' })
  getCookiePreferences(@Req() req: Request, @Query('visitorToken') visitorToken?: string) {
    return this.service.getCookiePreferences(req, visitorToken);
  }

  @Public()
  @Post('cookie-preferences')
  @ApiOperation({ summary: 'Save, customize, reject, or withdraw optional Cookie Preferences' })
  saveCookiePreferences(
    @Body() dto: UpdateCookiePreferenceDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.saveCookiePreferences(dto, req, res);
  }

  @Get('consents/me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user consent status and history across legal policies' })
  getMyConsents(@CurrentUser() user: AuthUserContext) {
    return this.service.getMyConsents(user);
  }

  @Post('consents')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Accept or withdraw explicit consent for a legal policy version' })
  recordConsent(
    @Body() dto: RecordLegalConsentDto,
    @CurrentUser() user: AuthUserContext,
    @Req() req: Request,
  ) {
    return this.service.recordConsent(dto, user, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('requests')
  @ApiBearerAuth()
  @RequirePermissions({ module: 'legal', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List Data Subject Rights requests (self for users, all for HR Admin)' })
  listRequests(@CurrentUser() user: AuthUserContext, @Query() query: RequestQueryDto) {
    return this.service.listRequests(user, query);
  }

  @Post('requests')
  @ApiBearerAuth()
  @RequirePermissions({ module: 'legal', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit a Data Access, Correction, or Deletion request' })
  createRequest(
    @Body() dto: CreateDataSubjectRequestDto,
    @CurrentUser() user: AuthUserContext,
    @Req() req: Request,
  ) {
    return this.service.createRequest(dto, user, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('requests/:id/review')
  @ApiBearerAuth()
  @RequirePermissions({ module: 'legal', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Review and fulfill/close a Data Subject Request (HR Admin only)' })
  reviewRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDataSubjectRequestDto,
    @CurrentUser() user: AuthUserContext,
    @Req() req: Request,
  ) {
    return this.service.reviewRequest(id, dto, user, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
}

@Module({
  controllers: [LegalController],
  providers: [LegalService],
  exports: [LegalService],
})
export class LegalModule {}
