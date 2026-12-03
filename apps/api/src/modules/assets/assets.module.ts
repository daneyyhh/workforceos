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
  AssetCondition,
  AssetStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { NotificationsService } from '../notifications/notifications.service';

export class CreateAssetCategoryDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateAssetDto {
  @ApiProperty()
  @IsString()
  assetTag: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsUUID('4')
  categoryId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string;

  @ApiProperty()
  @IsString()
  serialNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  purchaseCost?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  warrantyExpiry?: string;

  @ApiPropertyOptional({ enum: AssetCondition })
  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateAssetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  purchaseCost?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  warrantyExpiry?: string;

  @ApiPropertyOptional({ enum: AssetCondition })
  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

  @ApiPropertyOptional({ enum: AssetStatus })
  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AllocateAssetDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expectedReturnAt?: string;

  @ApiPropertyOptional({ enum: AssetCondition })
  @IsOptional()
  @IsEnum(AssetCondition)
  conditionOnIssue?: AssetCondition;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ReturnAssetDto {
  @ApiProperty({ enum: AssetCondition })
  @IsEnum(AssetCondition)
  conditionOnReturn: AssetCondition;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class TransferAssetDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateMaintenanceDto {
  @ApiProperty()
  @IsDateString()
  reportedAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  cost?: string;

  @ApiProperty()
  @IsString()
  description: string;
}

export class CompleteMaintenanceDto {
  @ApiProperty()
  @IsDateString()
  completedAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  cost?: string;
}

export class AssetQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AssetStatus })
  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;
}

export class SubmitAssetRequestDto {
  @ApiProperty({ example: 'ALLOCATION' })
  @IsString()
  requestType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  assetId?: string;

  @ApiProperty()
  @IsString()
  details: string;
}

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  private assertInventoryManagement(actor: AuthUserContext, action: PermissionAction) {
    if (!isHrAdmin(actor) && hasPermission(actor, 'assets', action) !== PermissionScope.ALL) {
      throw new ForbiddenException('Only HR Admin can manage company asset inventory and allocations');
    }
  }

  listCategories() {
    return this.prisma.assetCategory.findMany({
      include: { _count: { select: { assets: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(dto: CreateAssetCategoryDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.CREATE);
    const created = await this.prisma.assetCategory.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        description: dto.description,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_CATEGORY_CREATED',
      entityType: 'AssetCategory',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  async findAll(query: AssetQueryDto, actor: AuthUserContext) {
    const scope = hasPermission(actor, 'assets', PermissionAction.READ);
    if (!scope) throw new BadRequestException('Asset access denied');
    if (scope === PermissionScope.SELF) {
      const allocations = await this.prisma.assetAllocation.findMany({
        where: { employeeId: actor.employeeId ?? 'none', returnedAt: null },
        include: { asset: { include: { category: true } } },
      });
      return {
        data: allocations.map((a) => ({ ...a.asset, activeAllocation: a })),
        meta: buildPaginationMeta(1, allocations.length || 1, allocations.length),
      };
    }

    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'assets',
      PermissionAction.READ,
    );
    const where: Prisma.AssetWhereInput = {
      ...(visibleIds !== null
        ? { allocations: { some: { employeeId: { in: visibleIds }, returnedAt: null } } }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { assetTag: { contains: query.search, mode: 'insensitive' } },
              { serialNumber: { contains: query.search, mode: 'insensitive' } },
              { brand: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.asset.findMany({
        where,
        include: {
          category: true,
          allocations: {
            where: { returnedAt: null },
            include: {
              employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.asset.count({ where }),
    ]);
    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async create(dto: CreateAssetDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.CREATE);
    const asset = await this.prisma.asset.create({
      data: {
        assetTag: dto.assetTag.trim().toUpperCase(),
        name: dto.name.trim(),
        categoryId: dto.categoryId,
        brand: dto.brand,
        model: dto.model,
        serialNumber: dto.serialNumber.trim(),
        purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : null,
        purchaseCost: dto.purchaseCost ? new Prisma.Decimal(dto.purchaseCost) : null,
        warrantyExpiry: dto.warrantyExpiry ? new Date(dto.warrantyExpiry) : null,
        condition: dto.condition ?? AssetCondition.NEW,
        notes: dto.notes,
      },
      include: { category: true },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_CREATED',
      entityType: 'Asset',
      entityId: asset.id,
      afterData: asset,
    });
    return asset;
  }

  async update(id: string, dto: UpdateAssetDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const existing = await this.prisma.asset.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Asset not found');
    const updated = await this.prisma.asset.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.brand !== undefined ? { brand: dto.brand } : {}),
        ...(dto.model !== undefined ? { model: dto.model } : {}),
        ...(dto.purchaseDate !== undefined ? { purchaseDate: new Date(dto.purchaseDate) } : {}),
        ...(dto.purchaseCost !== undefined ? { purchaseCost: new Prisma.Decimal(dto.purchaseCost) } : {}),
        ...(dto.warrantyExpiry !== undefined ? { warrantyExpiry: new Date(dto.warrantyExpiry) } : {}),
        ...(dto.condition !== undefined ? { condition: dto.condition } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_UPDATED',
      entityType: 'Asset',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });
    return updated;
  }

  async listAllocations(actor: AuthUserContext, employeeId?: string, activeOnly?: string) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'assets',
      PermissionAction.READ,
    );
    return this.prisma.assetAllocation.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        ...(activeOnly === 'true' ? { returnedAt: null } : {}),
        ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
      },
      include: {
        asset: { include: { category: true } },
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
      orderBy: { allocatedAt: 'desc' },
      take: 300,
    });
  }

  async allocate(assetId: string, dto: AllocateAssetDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, deletedAt: null },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const allocation = await this.prisma.$transaction(async (tx) => {
      const asset = await tx.asset.findUnique({ where: { id: assetId } });
      if (!asset) throw new NotFoundException('Asset not found');
      if (asset.status !== AssetStatus.AVAILABLE) {
        throw new BadRequestException(`Asset is not available (current status: ${asset.status})`);
      }
      const active = await tx.assetAllocation.count({ where: { assetId, returnedAt: null } });
      if (active > 0) throw new BadRequestException('Asset already has an active allocation');

      const claimed = await tx.asset.updateMany({
        where: { id: assetId, status: AssetStatus.AVAILABLE },
        data: { status: AssetStatus.ALLOCATED },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Asset was allocated concurrently. Please refresh and try again.');
      }

      return tx.assetAllocation.create({
        data: {
          assetId,
          employeeId: dto.employeeId,
          expectedReturnAt: dto.expectedReturnAt ? new Date(dto.expectedReturnAt) : null,
          conditionOnIssue: dto.conditionOnIssue ?? asset.condition,
          notes: dto.notes,
          allocatedByUserId: actor.userId,
        },
        include: { asset: true, employee: true },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_ALLOCATED',
      entityType: 'AssetAllocation',
      entityId: allocation.id,
      afterData: allocation,
    });
    return allocation;
  }

  async returnAsset(allocationId: string, dto: ReturnAssetDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const allocation = await this.prisma.assetAllocation.findUnique({ where: { id: allocationId } });
    if (!allocation) throw new NotFoundException('Allocation not found');
    if (allocation.returnedAt) throw new BadRequestException('Asset has already been returned');

    const result = await this.prisma.$transaction(async (tx) => {
      const returned = await tx.assetAllocation.update({
        where: { id: allocationId },
        data: {
          returnedAt: new Date(),
          conditionOnReturn: dto.conditionOnReturn,
          notes: dto.notes ? `${allocation.notes ?? ''}\nReturn: ${dto.notes}`.trim() : allocation.notes,
        },
      });
      const needsMaintenance =
        dto.conditionOnReturn === AssetCondition.DAMAGED ||
        dto.conditionOnReturn === AssetCondition.POOR;
      await tx.asset.update({
        where: { id: allocation.assetId },
        data: {
          status: needsMaintenance ? AssetStatus.MAINTENANCE : AssetStatus.AVAILABLE,
          condition: dto.conditionOnReturn,
        },
      });
      return returned;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_RETURNED',
      entityType: 'AssetAllocation',
      entityId: allocationId,
      afterData: result,
    });
    return result;
  }

  async transfer(allocationId: string, dto: TransferAssetDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const allocation = await this.prisma.assetAllocation.findUnique({ where: { id: allocationId } });
    if (!allocation) throw new NotFoundException('Allocation not found');
    if (allocation.returnedAt) throw new BadRequestException('Allocation is already closed');
    if (allocation.employeeId === dto.employeeId) {
      throw new BadRequestException('Asset is already allocated to this employee');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.assetAllocation.update({
        where: { id: allocationId },
        data: { returnedAt: new Date(), conditionOnReturn: allocation.conditionOnIssue, notes: 'Transferred' },
      });
      const created = await tx.assetAllocation.create({
        data: {
          assetId: allocation.assetId,
          employeeId: dto.employeeId,
          conditionOnIssue: allocation.conditionOnIssue,
          notes: dto.notes ?? 'Transferred allocation',
          allocatedByUserId: actor.userId,
        },
        include: { asset: true, employee: true },
      });
      await this.auditLogs.log({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'ASSET_TRANSFERRED',
        entityType: 'AssetAllocation',
        entityId: created.id,
        beforeData: { employeeId: allocation.employeeId },
        afterData: { employeeId: dto.employeeId, assetId: allocation.assetId },
      });
      return created;
    });
  }

  async addMaintenance(assetId: string, dto: CreateMaintenanceDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const asset = await this.prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Asset not found');
    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.assetMaintenance.create({
        data: {
          assetId,
          reportedAt: new Date(dto.reportedAt),
          vendor: dto.vendor,
          cost: dto.cost ? new Prisma.Decimal(dto.cost) : null,
          description: dto.description,
        },
      });
      await tx.asset.update({ where: { id: assetId }, data: { status: AssetStatus.MAINTENANCE } });
      return created;
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_MAINTENANCE_LOGGED',
      entityType: 'AssetMaintenance',
      entityId: record.id,
      afterData: record,
    });
    return record;
  }

  async completeMaintenance(maintenanceId: string, dto: CompleteMaintenanceDto, actor: AuthUserContext) {
    this.assertInventoryManagement(actor, PermissionAction.UPDATE);
    const record = await this.prisma.assetMaintenance.findUnique({ where: { id: maintenanceId } });
    if (!record) throw new NotFoundException('Maintenance record not found');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.assetMaintenance.update({
        where: { id: maintenanceId },
        data: {
          completedAt: new Date(dto.completedAt),
          ...(dto.cost ? { cost: new Prisma.Decimal(dto.cost) } : {}),
        },
      });
      await tx.asset.update({
        where: { id: record.assetId },
        data: { status: AssetStatus.AVAILABLE, condition: AssetCondition.GOOD },
      });
      return result;
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_MAINTENANCE_COMPLETED',
      entityType: 'AssetMaintenance',
      entityId: maintenanceId,
      afterData: updated,
    });
    return updated;
  }

  async maintenanceHistory(assetId: string) {
    return this.prisma.assetMaintenance.findMany({
      where: { assetId },
      orderBy: { reportedAt: 'desc' },
    });
  }

  async myAssets(actor: AuthUserContext) {
    if (!actor.employeeId) return [];
    return this.prisma.assetAllocation.findMany({
      where: { employeeId: actor.employeeId },
      include: { asset: { include: { category: true } } },
      orderBy: { allocatedAt: 'desc' },
    });
  }

  async submitRequest(dto: SubmitAssetRequestDto, actor: AuthUserContext) {
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ASSET_REQUEST_SUBMITTED',
      entityType: 'AssetRequest',
      entityId: dto.assetId ?? actor.userId,
      afterData: {
        requestType: dto.requestType.trim().toUpperCase(),
        assetId: dto.assetId ?? null,
        details: dto.details.trim(),
      },
    });
    const hrUsers = await this.prisma.userRole.findMany({
      where: { role: { code: 'HR_ADMIN' } },
      select: { userId: true },
    });
    for (const u of hrUsers.slice(0, 5)) {
      await this.notifications.notify({
        userId: u.userId,
        category: 'ASSETS',
        title: `Asset request (${dto.requestType.trim().toUpperCase()})`,
        message: `${actor.email}: ${dto.details.trim().slice(0, 140)}`,
        actionUrl: '/assets',
      });
    }
    return {
      submitted: true,
      requestType: dto.requestType.trim().toUpperCase(),
      assetId: dto.assetId ?? null,
    };
  }
}

@ApiTags('Assets')
@ApiBearerAuth()
@Controller('assets')
export class AssetsController {
  constructor(private readonly service: AssetsService) {}

  @Get('categories')
  @RequirePermissions({ module: 'assets', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List asset categories' })
  categories() {
    return this.service.listCategories();
  }

  @Post('categories')
  @RequirePermissions({ module: 'assets', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create asset category' })
  createCategory(@Body() dto: CreateAssetCategoryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.createCategory(dto, actor);
  }

  @Get('allocations')
  @RequirePermissions({ module: 'assets', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List asset allocation history within scope' })
  allocations(
    @CurrentUser() actor: AuthUserContext,
    @Query('employeeId') employeeId?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.service.listAllocations(actor, employeeId, activeOnly);
  }

  @Get('my')
  @RequirePermissions({ module: 'assets', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List assets allocated to me' })
  my(@CurrentUser() actor: AuthUserContext) {
    return this.service.myAssets(actor);
  }

  @Post('requests')
  @RequirePermissions({ module: 'assets', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Submit an asset allocation, return, or damage request to HR Admin' })
  submitRequest(@Body() dto: SubmitAssetRequestDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.submitRequest(dto, actor);
  }

  @Get(':id/maintenance')
  @RequirePermissions({ module: 'assets', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get asset maintenance history' })
  maintenance(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.maintenanceHistory(id);
  }

  @Get()
  @RequirePermissions({ module: 'assets', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List assets with search, filters and pagination' })
  findAll(@Query() query: AssetQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.findAll(query, actor);
  }

  @Post()
  @RequirePermissions({ module: 'assets', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register an asset' })
  create(@Body() dto: CreateAssetDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update an asset' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.update(id, dto, actor);
  }

  @Post(':id/allocate')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Allocate an available asset to an employee' })
  allocate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AllocateAssetDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.allocate(id, dto, actor);
  }

  @Post('allocations/:id/return')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Return an allocated asset' })
  returnAsset(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReturnAssetDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.returnAsset(id, dto, actor);
  }

  @Post('allocations/:id/transfer')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Transfer an allocation to another employee' })
  transfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferAssetDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.transfer(id, dto, actor);
  }

  @Post(':id/maintenance')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Log asset maintenance' })
  addMaintenance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMaintenanceDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.addMaintenance(id, dto, actor);
  }

  @Post('maintenance/:id/complete')
  @RequirePermissions({ module: 'assets', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Complete maintenance and return asset to available pool' })
  completeMaintenance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMaintenanceDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.completeMaintenance(id, dto, actor);
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [AssetsController],
  providers: [AssetsService],
  exports: [AssetsService],
})
export class AssetsModule {}
