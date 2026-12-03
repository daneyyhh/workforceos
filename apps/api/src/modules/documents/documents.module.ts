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
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { DocumentCategory, PermissionAction, Prisma } from '@prisma/client';
import { Response } from 'express';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { StorageService } from '../../common/storage/storage.service';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  Public,
  RequirePermissions,
  isFinanceUser,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';

export class UploadDocumentDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty({ enum: DocumentCategory })
  @IsEnum(DocumentCategory)
  category: DocumentCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isConfidential?: boolean;
}

export class DocumentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiPropertyOptional({ enum: DocumentCategory })
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;
}

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresAcknowledgement?: boolean;

  @ApiProperty()
  @IsDateString()
  effectiveDate: string;
}

export class UpdatePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contentMarkdown?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresAcknowledgement?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async visibleEmployeeIds(actor: AuthUserContext, action: PermissionAction) {
    return this.scopeService.resolveVisibleEmployeeIds(actor, 'documents', action);
  }

  async findAll(query: DocumentQueryDto, actor: AuthUserContext) {
    const visibleIds = await this.visibleEmployeeIds(actor, PermissionAction.READ);
    const hrAdmin = isHrAdmin(actor);
    const finance = isFinanceUser(actor);

    const where: Prisma.EmployeeDocumentWhereInput = {
      deletedAt: null,
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { fileName: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
      ...(!hrAdmin ? { isConfidential: false } : {}),
      ...(finance
        ? {
            OR: [
              { employeeId: actor.employeeId ?? '__none__' },
              {
                isConfidential: false,
                category: {
                  in: [
                    DocumentCategory.CONTRACT,
                    DocumentCategory.OFFER_LETTER,
                    DocumentCategory.APPOINTMENT_LETTER,
                    DocumentCategory.POLICY,
                    DocumentCategory.OTHER,
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.employeeDocument.findMany({
        where,
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.employeeDocument.count({ where }),
    ]);

    return {
      data: items.map((item) => {
        const copy: Record<string, unknown> = { ...item };
        delete copy.storageKey;
        delete copy.checksumSha256;
        return copy;
      }),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async upload(
    file: Express.Multer.File | undefined,
    dto: UploadDocumentDto,
    actor: AuthUserContext,
  ) {
    if (!file) throw new BadRequestException('A document file is required');
    const targetEmployeeId = dto.employeeId ?? actor.employeeId;
    if (!targetEmployeeId) {
      throw new BadRequestException('employeeId is required when the actor has no employee profile');
    }

    const visibleIds = await this.visibleEmployeeIds(actor, PermissionAction.CREATE);
    if (visibleIds !== null && !visibleIds.includes(targetEmployeeId)) {
      throw new BadRequestException('You are not authorized to upload documents for this employee');
    }

    const stored = await this.storage.putPrivateObject({
      prefix: `employees/${targetEmployeeId}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });

    const document = await this.prisma.employeeDocument.create({
      data: {
        employeeId: targetEmployeeId,
        title: dto.title.trim(),
        category: dto.category,
        fileName: file.originalname,
        mimeType: stored.mimeType,
        fileSizeBytes: stored.fileSizeBytes,
        storageKey: stored.storageKey,
        checksumSha256: stored.checksumSha256,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        isConfidential: dto.isConfidential ?? false,
        uploadedByUserId: actor.userId,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'EmployeeDocument',
      entityId: document.id,
      afterData: {
        title: document.title,
        category: document.category,
        employeeId: document.employeeId,
        fileName: document.fileName,
      },
    });

    return document;
  }

  async createDownloadUrl(id: string, actor: AuthUserContext) {
    const doc = await this.prisma.employeeDocument.findFirst({ where: { id, deletedAt: null } });
    if (!doc) throw new NotFoundException('Document not found');

    const visibleIds = await this.visibleEmployeeIds(actor, PermissionAction.READ);
    if (doc.employeeId && visibleIds !== null && !visibleIds.includes(doc.employeeId)) {
      throw new ForbiddenException('You are not authorized to download this document');
    }
    if (doc.isConfidential && !isHrAdmin(actor)) {
      throw new ForbiddenException('Confidential document access is restricted to HR Admin');
    }
    if (
      isFinanceUser(actor) &&
      doc.employeeId !== actor.employeeId &&
      ['IDENTITY', 'RESUME'].includes(doc.category)
    ) {
      throw new ForbiddenException('Finance cannot access personal identity or resume documents');
    }

    const signed = await this.storage.createSignedDownloadUrl({
      storageKey: doc.storageKey,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DOCUMENT_DOWNLOAD_LINK_ISSUED',
      entityType: 'EmployeeDocument',
      entityId: doc.id,
    });

    return { ...signed, fileName: doc.fileName, mimeType: doc.mimeType };
  }

  async signedDownload(token: string): Promise<{ buffer: Buffer; name: string; mime: string }> {
    const payload = this.storage.verifySignedToken(token);
    const buffer = await this.storage.readLocalPrivateObject(payload.key);
    return { buffer, name: payload.name, mime: payload.mime };
  }

  async remove(id: string, actor: AuthUserContext) {
    const doc = await this.prisma.employeeDocument.findFirst({ where: { id, deletedAt: null } });
    if (!doc) throw new NotFoundException('Document not found');

    const visibleIds = await this.visibleEmployeeIds(actor, PermissionAction.DELETE);
    if (doc.employeeId && visibleIds !== null && !visibleIds.includes(doc.employeeId)) {
      throw new BadRequestException('You are not authorized to delete this document');
    }

    await this.prisma.employeeDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.storage.deletePrivateObject(doc.storageKey).catch(() => undefined);

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'DOCUMENT_DELETED',
      entityType: 'EmployeeDocument',
      entityId: id,
      beforeData: { title: doc.title, fileName: doc.fileName },
    });

    return { deleted: true };
  }

  listPolicies() {
    return this.prisma.companyPolicy.findMany({
      orderBy: [{ effectiveDate: 'desc' }, { title: 'asc' }],
      include: { _count: { select: { acknowledgements: true } } },
    });
  }

  async createPolicy(dto: CreatePolicyDto, actor: AuthUserContext) {
    const policy = await this.prisma.companyPolicy.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        title: dto.title.trim(),
        version: dto.version,
        summary: dto.summary,
        contentMarkdown: dto.contentMarkdown,
        requiresAcknowledgement: dto.requiresAcknowledgement ?? true,
        effectiveDate: new Date(dto.effectiveDate),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'POLICY_CREATED',
      entityType: 'CompanyPolicy',
      entityId: policy.id,
      afterData: policy,
    });
    return policy;
  }

  async updatePolicy(id: string, dto: UpdatePolicyDto, actor: AuthUserContext) {
    const existing = await this.prisma.companyPolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Policy not found');
    const updated = await this.prisma.companyPolicy.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.version !== undefined ? { version: dto.version } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
        ...(dto.contentMarkdown !== undefined ? { contentMarkdown: dto.contentMarkdown } : {}),
        ...(dto.requiresAcknowledgement !== undefined
          ? { requiresAcknowledgement: dto.requiresAcknowledgement }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'POLICY_UPDATED',
      entityType: 'CompanyPolicy',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async acknowledgePolicy(id: string, actor: AuthUserContext, ipAddress?: string) {
    if (!actor.employeeId) throw new BadRequestException('No employee profile linked to this account');
    const policy = await this.prisma.companyPolicy.findFirst({ where: { id, isActive: true } });
    if (!policy) throw new NotFoundException('Policy not found');

    const ack = await this.prisma.policyAcknowledgement.upsert({
      where: { policyId_employeeId: { policyId: id, employeeId: actor.employeeId } },
      update: {},
      create: {
        policyId: id,
        employeeId: actor.employeeId,
        ipAddress: ipAddress ?? null,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'POLICY_ACKNOWLEDGED',
      entityType: 'CompanyPolicy',
      entityId: id,
    });
    return ack;
  }

  async myPolicies(actor: AuthUserContext) {
    const policies = await this.prisma.companyPolicy.findMany({
      where: { isActive: true },
      orderBy: { effectiveDate: 'desc' },
      include: {
        acknowledgements: actor.employeeId
          ? { where: { employeeId: actor.employeeId } }
          : { where: { employeeId: 'none' } },
      },
    });
    return policies.map((p) => ({
      ...p,
      acknowledged: p.acknowledgements.length > 0,
      acknowledgedAt: p.acknowledgements[0]?.acknowledgedAt ?? null,
    }));
  }
}

@ApiTags('Documents & Policies')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly service: DocumentsService) {}

  @Public()
  @Get('signed-download')
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Download a private object using a short-lived signed token' })
  async signedDownload(@Query('token') token: string, @Res({ passthrough: true }) res: Response) {
    if (!token) throw new BadRequestException('Download token is required');
    const file = await this.service.signedDownload(token);
    res.setHeader('Content-Type', file.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.name.replace(/"/g, '')}"`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }

  @Get('policies')
  @ApiOperation({ summary: 'List company policies' })
  policies() {
    return this.service.listPolicies();
  }

  @Get('policies/my')
  @ApiOperation({ summary: 'List policies with my acknowledgement status' })
  myPolicies(@CurrentUser() actor: AuthUserContext) {
    return this.service.myPolicies(actor);
  }

  @Post('policies')
  @RequirePermissions({ module: 'documents', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a company policy' })
  createPolicy(@Body() dto: CreatePolicyDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createPolicy(dto, actor);
  }

  @Patch('policies/:id')
  @RequirePermissions({ module: 'documents', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update a company policy' })
  updatePolicy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePolicyDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.updatePolicy(id, dto, actor);
  }

  @Post('policies/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge a policy as the current employee' })
  acknowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUserContext,
    @Query('ip') ip?: string,
  ) {
    return this.service.acknowledgePolicy(id, actor, ip);
  }

  @Get()
  @RequirePermissions({ module: 'documents', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List employee documents within authorized scope' })
  findAll(@Query() query: DocumentQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Post('upload')
  @RequirePermissions({ module: 'documents', action: PermissionAction.CREATE })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a private employee document' })
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.upload(file, dto, actor);
  }

  @Get(':id/download-url')
  @RequirePermissions({ module: 'documents', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Issue a short-lived signed download URL' })
  downloadUrl(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.createDownloadUrl(id, actor);
  }

  @Delete(':id')
  @RequirePermissions({ module: 'documents', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Soft-delete a document and remove the stored object' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.service.remove(id, actor);
  }
}

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
