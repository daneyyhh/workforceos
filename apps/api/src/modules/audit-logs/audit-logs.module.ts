import { Injectable, Module, Controller, Get, Query, Global, ForbiddenException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PermissionAction, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaginationQueryDto, buildPaginationMeta } from '../../common/dto/pagination.dto';
import {
  AuthUserContext,
  CurrentUser,
  RequirePermissions,
  isFinanceUser,
  isHrAdmin,
} from '../../common/security/rbac';

const SENSITIVE_KEY_PATTERN =
  /password|passwordHash|secret|token|refreshToken|accessToken|bankAccountNumber|panNumber|aadhaar/i;

export function redactSensitiveData(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Prisma.Decimal.isDecimal(value)) {
    return value.toString();
  }
  if (typeof value === 'object') {
    if (typeof (value as { toJSON?: unknown }).toJSON === 'function') {
      return redactSensitiveData((value as { toJSON: () => unknown }).toJSON());
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveData(v);
      }
    }
    return out;
  }
  return value;
}

export class AuditLogQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsString()
  action?: string;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    actorUserId?: string | null;
    actorEmail?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    beforeData?: unknown;
    afterData?: unknown;
    metadata?: unknown;
  }) {
    const beforeRedacted = params.beforeData !== undefined ? redactSensitiveData(params.beforeData) : undefined;
    const afterRedacted = params.afterData !== undefined ? redactSensitiveData(params.afterData) : undefined;
    const metaRedacted = params.metadata !== undefined ? redactSensitiveData(params.metadata) : undefined;

    return this.prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        actorEmail: params.actorEmail ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
        beforeData: beforeRedacted as Prisma.InputJsonValue | undefined,
        afterData: afterRedacted as Prisma.InputJsonValue | undefined,
        metadata: metaRedacted as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async enrichLogsWithActorInfo<T extends { actorUserId?: string | null; actorEmail?: string | null }>(
    items: T[],
  ): Promise<Array<T & { actorName: string; actorRole: string | null }>> {
    const actorIds = Array.from(new Set(items.map((i) => i.actorUserId).filter((v): v is string => Boolean(v))));
    const actorEmails = Array.from(new Set(items.map((i) => i.actorEmail).filter((v): v is string => Boolean(v))));
    if (actorIds.length === 0 && actorEmails.length === 0) {
      return items.map((item) => ({ ...item, actorName: item.actorEmail ?? 'System', actorRole: null }));
    }

    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          ...(actorIds.length > 0 ? [{ id: { in: actorIds } }] : []),
          ...(actorEmails.length > 0 ? [{ email: { in: actorEmails } }] : []),
        ],
      },
      select: {
        id: true,
        email: true,
        employee: { select: { firstName: true, lastName: true } },
        userRole: { select: { role: { select: { name: true } } } },
      },
    });

    const byId = new Map(users.map((u) => [u.id, u]));
    const byEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));

    return items.map((item) => {
      const u =
        (item.actorUserId ? byId.get(item.actorUserId) : undefined) ??
        (item.actorEmail ? byEmail.get(item.actorEmail.toLowerCase()) : undefined);
      const empName = u?.employee
        ? [u.employee.firstName, u.employee.lastName].filter(Boolean).join(' ').trim()
        : '';
      return {
        ...item,
        actorName: empName || item.actorEmail || 'System',
        actorRole: u?.userRole?.role?.name ?? null,
      };
    });
  }

  async findAll(query: AuditLogQueryDto, actor: AuthUserContext) {
    const where: Prisma.AuditLogWhereInput = {};
    if (!isHrAdmin(actor)) {
      if (!isFinanceUser(actor)) {
        throw new ForbiddenException('Not authorized to access system audit logs');
      }
      where.entityType = {
        in: [
          'PayrollRun',
          'PayrollItem',
          'PayrollAdjustment',
          'SalaryStructure',
          'SalaryComponent',
          'EmployeeSalaryAssignment',
          'OvertimeRequest',
          'OvertimeRecord',
          'OffboardingProcess',
        ],
      };
    }
    if (query.entityType && isHrAdmin(actor)) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = { contains: query.action, mode: 'insensitive' };
    if (query.search) {
      const term = query.search.trim();
      const matchingUsers = await this.prisma.user.findMany({
        where: {
          employee: {
            OR: [
              { firstName: { contains: term, mode: 'insensitive' } },
              { lastName: { contains: term, mode: 'insensitive' } },
            ],
          },
        },
        select: { id: true },
      });
      const matchingUserIds = matchingUsers.map((u) => u.id);
      where.OR = [
        { actorEmail: { contains: term, mode: 'insensitive' } },
        { action: { contains: term, mode: 'insensitive' } },
        { entityType: { contains: term, mode: 'insensitive' } },
        ...(matchingUserIds.length > 0 ? [{ actorUserId: { in: matchingUserIds } }] : []),
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: await this.enrichLogsWithActorInfo(items),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions({ module: 'audit_logs', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List immutable audit logs' })
  findAll(@Query() query: AuditLogQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.auditLogsService.findAll(query, actor);
  }
}

@Global()
@Module({
  controllers: [AuditLogsController],
  providers: [AuditLogsService],
  exports: [AuditLogsService],
})
export class AuditLogsModule {}
