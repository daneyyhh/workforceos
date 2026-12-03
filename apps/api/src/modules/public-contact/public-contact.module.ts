import crypto from 'crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EnquiryStatus, EnquirySubject, PermissionAction } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Request } from 'express';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { Public, RequirePermissions } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class CreateContactEnquiryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(160)
  workEmail!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  companyName!: string;

  @IsEnum(EnquirySubject)
  subject!: EnquirySubject;

  @IsString()
  @MinLength(15)
  @MaxLength(2500)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourcePath?: string;

  /**
   * Anti-spam honeypot field. Automated bots filling hidden fields are rejected.
   */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  website?: string;

  /**
   * Elapsed form interaction time in milliseconds to catch instant automated submissions.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86_400_000)
  submittedAfterMs?: number;
}

export class ContactEnquiryQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(EnquiryStatus)
  status?: EnquiryStatus;
}

function generateReferenceCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ENQ-${datePart}-${randomPart}`;
}

@Injectable()
export class PublicContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async submit(
    dto: CreateContactEnquiryDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.website && dto.website.trim().length > 0) {
      throw new BadRequestException('Invalid enquiry submission detected');
    }
    if (dto.submittedAfterMs !== undefined && dto.submittedAfterMs < 600) {
      throw new BadRequestException('Please review your message briefly before submitting');
    }

    const name = dto.name.trim();
    const workEmail = dto.workEmail.trim().toLowerCase();
    const companyName = dto.companyName.trim();
    const message = dto.message.trim();
    const referenceCode = generateReferenceCode();

    const created = await this.prisma.publicContactEnquiry.create({
      data: {
        referenceCode,
        name,
        workEmail,
        companyName,
        subject: dto.subject,
        message,
        sourcePath: dto.sourcePath?.trim().slice(0, 120) || '/',
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 500) ?? null,
      },
    });

    await this.auditLogs.log({
      actorEmail: workEmail,
      action: 'PUBLIC_CONTACT_ENQUIRY_SUBMITTED',
      entityType: 'PublicContactEnquiry',
      entityId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterData: {
        referenceCode: created.referenceCode,
        companyName: created.companyName,
        subject: created.subject,
      },
    });

    const notifyTo = process.env.CONTACT_NOTIFY_EMAIL;
    if (notifyTo) {
      await this.mail
        .sendEmail({
          to: notifyTo,
          subject: `[WorkforceOS Enquiry ${created.referenceCode}] ${created.subject} — ${created.companyName}`,
          text: [
            `Reference: ${created.referenceCode}`,
            `Name: ${created.name}`,
            `Work Email: ${created.workEmail}`,
            `Company: ${created.companyName}`,
            `Subject: ${created.subject}`,
            '',
            created.message,
          ].join('\n'),
        })
        .catch(() => undefined);
    }

    return {
      id: created.id,
      referenceCode: created.referenceCode,
      status: created.status,
      submittedAt: created.createdAt.toISOString(),
    };
  }

  async findAll(query: ContactEnquiryQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      this.prisma.publicContactEnquiry.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.publicContactEnquiry.count({ where }),
    ]);

    return {
      data: items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}

@ApiTags('Public Contact')
@Controller('public/contact')
export class PublicContactController {
  constructor(private readonly service: PublicContactService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @ApiOperation({ summary: 'Submit a public WorkforceOS enquiry or demo request' })
  submit(@Body() dto: CreateContactEnquiryDto, @Req() req: Request) {
    return this.service.submit(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get()
  @ApiBearerAuth()
  @RequirePermissions({ module: 'settings', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List submitted public enquiries (HR Admin only)' })
  findAll(@Query() query: ContactEnquiryQueryDto) {
    return this.service.findAll(query);
  }
}

@Module({
  controllers: [PublicContactController],
  providers: [PublicContactService],
  exports: [PublicContactService],
})
export class PublicContactModule {}
