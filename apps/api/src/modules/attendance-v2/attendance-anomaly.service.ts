import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AnomalySeverity,
  AnomalyStatus,
  AnomalyType,
  PermissionAction,
  PermissionScope,
  Prisma,
} from '@prisma/client';
import { toCompanyDateString } from '@workforceos/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';

export interface RaiseAnomalyInput {
  employeeId: string;
  attendanceRecordId?: string | null;
  anomalyDate: Date;
  anomalyType: AnomalyType;
  severity: AnomalySeverity;
  ruleCode: string;
  summary: string;
  details?: Record<string, unknown>;
}

@Injectable()
export class AttendanceAnomalyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyScope: HierarchyScopeService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async raiseAnomalyIfNew(input: RaiseAnomalyInput) {
    const existing = await this.prisma.attendanceAnomaly.findFirst({
      where: {
        employeeId: input.employeeId,
        anomalyDate: input.anomalyDate,
        ruleCode: input.ruleCode,
        status: { in: [AnomalyStatus.OPEN, AnomalyStatus.UNDER_REVIEW, AnomalyStatus.ESCALATED] },
      },
    });
    if (existing) {
      return existing;
    }

    const created = await this.prisma.attendanceAnomaly.create({
      data: {
        employeeId: input.employeeId,
        attendanceRecordId: input.attendanceRecordId ?? null,
        anomalyDate: input.anomalyDate,
        anomalyType: input.anomalyType,
        severity: input.severity,
        status: AnomalyStatus.OPEN,
        ruleCode: input.ruleCode,
        summary: input.summary.slice(0, 400),
        details: (input.details ?? {}) as Prisma.InputJsonValue,
      },
    });

    if (input.severity === AnomalySeverity.HIGH || input.severity === AnomalySeverity.CRITICAL) {
      const emp = await this.prisma.employee.findUnique({
        where: { id: input.employeeId },
        include: { reportingManager: { include: { user: true } } },
      });
      if (emp?.reportingManager?.userId) {
        await this.notifications.notify({
          userId: emp.reportingManager.userId,
          category: 'ATTENDANCE',
          title: `Attendance anomaly flagged for ${emp.firstName} ${emp.lastName}`,
          message: input.summary,
          actionUrl: '/attendance/anomalies',
          dedupeKey: `anomaly:${created.id}`,
        });
      }
    }

    return created;
  }

  async checkRepeatedLateArrivals(employeeId: string, asOfDate: Date, threshold = 3) {
    const windowStart = new Date(asOfDate);
    windowStart.setUTCDate(windowStart.getUTCDate() - 30);

    const lateCount = await this.prisma.attendanceRecord.count({
      where: {
        employeeId,
        status: 'LATE',
        attendanceDate: { gte: windowStart, lte: asOfDate },
      },
    });

    if (lateCount >= threshold) {
      await this.raiseAnomalyIfNew({
        employeeId,
        anomalyDate: asOfDate,
        anomalyType: AnomalyType.REPEATED_LATE,
        severity: AnomalySeverity.HIGH,
        ruleCode: 'REPEATED_LATE_30D',
        summary: `${lateCount} late arrivals recorded within the past 30 days (policy threshold: ${threshold}).`,
        details: { lateCount, threshold, windowDays: 30 },
      });
    }
  }

  async scanOpenAnomalies(lookbackDays = 7) {
    const todayStr = toCompanyDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const fromDate = new Date(todayDate);
    fromDate.setUTCDate(fromDate.getUTCDate() - Math.max(1, lookbackDays));

    const openRecords = await this.prisma.attendanceRecord.findMany({
      where: {
        attendanceDate: { gte: fromDate, lt: todayDate },
        checkInAt: { not: null },
        checkOutAt: null,
      },
      include: { employee: true },
    });

    let createdCount = 0;
    for (const rec of openRecords) {
      const existing = await this.prisma.attendanceAnomaly.findFirst({
        where: {
          employeeId: rec.employeeId,
          anomalyDate: rec.attendanceDate,
          ruleCode: 'MISSING_CHECKOUT_EOD',
        },
      });
      if (!existing) {
        await this.raiseAnomalyIfNew({
          employeeId: rec.employeeId,
          attendanceRecordId: rec.id,
          anomalyDate: rec.attendanceDate,
          anomalyType: AnomalyType.MISSING_CHECKOUT,
          severity: AnomalySeverity.MEDIUM,
          ruleCode: 'MISSING_CHECKOUT_EOD',
          summary: `Missing check-out punch on ${toCompanyDateString(rec.attendanceDate)} after check-in.`,
          details: { checkInAt: rec.checkInAt, source: rec.source },
        });
        createdCount += 1;

        if (rec.employee.userId) {
          await this.notifications.notify({
            userId: rec.employee.userId,
            category: 'ATTENDANCE',
            title: 'Missing attendance check-out detected',
            message: `Your attendance on ${toCompanyDateString(rec.attendanceDate)} is missing a check-out punch. Please submit a regularization if needed.`,
            actionUrl: '/attendance/adjustments',
            dedupeKey: `missing-out:${rec.id}`,
          });
        }
      }
    }

    return { scannedRecords: openRecords.length, anomaliesCreated: createdCount };
  }

  async listAnomalies(
    query: {
      status?: AnomalyStatus;
      anomalyType?: AnomalyType;
      severity?: AnomalySeverity;
      employeeId?: string;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    },
    actor: AuthUserContext,
  ) {
    const mod = hasPermission(actor, 'workforce', PermissionAction.READ)
      ? 'workforce'
      : 'attendance';
    const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
      actor,
      mod,
      PermissionAction.READ,
    );
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const where: Prisma.AttendanceAnomalyWhereInput = {};

    if (scopedIds) {
      where.employeeId = query.employeeId
        ? scopedIds.includes(query.employeeId)
          ? query.employeeId
          : '__none__'
        : { in: scopedIds };
    } else if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.status) where.status = query.status;
    if (query.anomalyType) where.anomalyType = query.anomalyType;
    if (query.severity) where.severity = query.severity;
    if (query.fromDate || query.toDate) {
      where.anomalyDate = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T00:00:00.000Z`) } : {}),
      };
    }

    const [rows, total] = await Promise.all([
      this.prisma.attendanceAnomaly.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              department: { select: { id: true, name: true } },
            },
          },
          reviews: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: [{ status: 'asc' }, { detectedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.attendanceAnomaly.count({ where }),
    ]);

    return {
      data: rows,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async reviewAnomaly(
    id: string,
    dto: { decisionStatus: AnomalyStatus; notes: string },
    actor: AuthUserContext,
  ) {
    const scope =
      hasPermission(actor, 'workforce', PermissionAction.APPROVE) ||
      hasPermission(actor, 'attendance', PermissionAction.APPROVE);
    if (!scope) throw new ForbiddenException('Not authorized to review attendance anomalies');

    const anomaly = await this.prisma.attendanceAnomaly.findUnique({
      where: { id },
      include: { employee: { select: { id: true, userId: true } } },
    });
    if (!anomaly) throw new NotFoundException('Attendance anomaly not found');

    if (scope !== PermissionScope.ALL) {
      const mod = hasPermission(actor, 'workforce', PermissionAction.APPROVE)
        ? 'workforce'
        : 'attendance';
      const scopedIds = await this.hierarchyScope.resolveVisibleEmployeeIds(
        actor,
        mod,
        PermissionAction.APPROVE,
      );
      if (scopedIds && !scopedIds.includes(anomaly.employeeId)) {
        throw new ForbiddenException('Cannot review anomalies outside your reporting scope');
      }
    }

    const isFinal =
      dto.decisionStatus === AnomalyStatus.RESOLVED ||
      dto.decisionStatus === AnomalyStatus.DISMISSED;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.attendanceAnomalyReview.create({
        data: {
          anomalyId: id,
          reviewerUserId: actor.userId,
          decisionStatus: dto.decisionStatus,
          notes: dto.notes,
        },
      });
      return tx.attendanceAnomaly.update({
        where: { id },
        data: {
          status: dto.decisionStatus,
          resolvedAt: isFinal ? new Date() : null,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          reviews: { orderBy: { createdAt: 'desc' } },
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ATTENDANCE_ANOMALY_REVIEWED',
      entityType: 'AttendanceAnomaly',
      entityId: id,
      beforeData: { status: anomaly.status },
      afterData: { status: dto.decisionStatus, notes: dto.notes },
    });

    if (anomaly.employee.userId) {
      await this.notifications.notify({
        userId: anomaly.employee.userId,
        category: 'ATTENDANCE',
        title: `Attendance flag marked ${dto.decisionStatus}`,
        message: dto.notes,
        actionUrl: '/my-attendance',
      });
    }

    return updated;
  }
}
