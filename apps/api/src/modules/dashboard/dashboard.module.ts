import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  AdjustmentStatus,
  AttendanceStatus,
  ClientStatus,
  EmploymentStatus,
  LeaveRequestStatus,
  LifecycleStatus,
  NotificationChannel,
  PayrollRunStatus,
  PermissionAction,
  ReviewStatus,
} from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  hasPermission,
  isFinanceUser,
  isHrAdmin,
  isManagerUser,
} from '../../common/security/rbac';

const ACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.ACTIVE,
  EmploymentStatus.PROBATION,
  EmploymentStatus.NOTICE_PERIOD,
];

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function daysUntilAnnual(anchor: Date, today: Date): number {
  const next = new Date(Date.UTC(today.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate()));
  if (next < today) next.setUTCFullYear(next.getUTCFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
  ) {}

  async getDashboard(actor: AuthUserContext, dateIso?: string, departmentId?: string) {
    const company = await this.prisma.companySetting.findFirst();
    const tz = company?.timezone || 'Asia/Kolkata';
    const todayIso = dateIso || formatInTimeZone(new Date(), tz, 'yyyy-MM-dd');
    const today = utcDate(todayIso);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
    const trendStart = addDays(today, -13);

    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'dashboard',
      PermissionAction.READ,
    );
    const canViewRecruitment = Boolean(hasPermission(actor, 'recruitment', PermissionAction.READ));
    const canViewCompanyPayroll = isHrAdmin(actor) || isFinanceUser(actor);
    const canViewBirthdays = !isFinanceUser(actor) || isHrAdmin(actor);
    const employeeWhere = {
      deletedAt: null,
      ...(visibleIds !== null ? { id: { in: visibleIds } } : {}),
      ...(departmentId ? { departmentId } : {}),
    };

    const [
      employees,
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      newJoiners,
      todayAttendance,
      pendingLeaveApprovals,
      pendingAdjustments,
      openPositions,
      departmentGroups,
      trendRecords,
      leaveRequests,
      adjustmentRequests,
      recentActivities,
      payrollRuns,
      holidays,
    ] = await Promise.all([
      this.prisma.employee.findMany({
        where: employeeWhere,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dateOfBirth: true,
          joiningDate: true,
          departmentId: true,
          department: { select: { name: true } },
        },
      }),
      this.prisma.employee.count({ where: employeeWhere }),
      this.prisma.employee.count({
        where: { ...employeeWhere, employmentStatus: { in: ACTIVE_STATUSES } },
      }),
      this.prisma.employee.count({
        where: {
          ...employeeWhere,
          employmentStatus: { in: [EmploymentStatus.INACTIVE, EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED] },
        },
      }),
      this.prisma.employee.count({
        where: { ...employeeWhere, joiningDate: { gte: monthStart, lte: monthEnd } },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          attendanceDate: today,
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
        select: { employeeId: true, status: true },
      }),
      this.prisma.leaveRequest.count({
        where: {
          status: { in: [LeaveRequestStatus.PENDING_MANAGER, LeaveRequestStatus.PENDING_HR] },
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
      }),
      this.prisma.attendanceAdjustment.count({
        where: {
          status: AdjustmentStatus.PENDING,
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
        },
      }),
      canViewRecruitment
        ? this.prisma.jobOpening.count({ where: { status: 'OPEN' } })
        : Promise.resolve(0),
      this.prisma.employee.groupBy({
        by: ['departmentId'],
        where: { ...employeeWhere, employmentStatus: { in: ACTIVE_STATUSES } },
        _count: { id: true },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          attendanceDate: { gte: trendStart, lte: today },
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
        select: { attendanceDate: true, status: true },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          status: { in: [LeaveRequestStatus.PENDING_MANAGER, LeaveRequestStatus.PENDING_HR] },
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              department: { select: { name: true } },
            },
          },
          leaveType: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 8,
      }),
      this.prisma.attendanceAdjustment.findMany({
        where: {
          status: AdjustmentStatus.PENDING,
          ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
        },
        include: {
          employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 5,
      }),
      this.prisma.auditLog.findMany({
        where: isHrAdmin(actor)
          ? {}
          : isFinanceUser(actor)
            ? {
                entityType: {
                  in: [
                    'PayrollRun',
                    'PayrollAdjustment',
                    'SalaryStructure',
                    'EmployeeSalary',
                    'OvertimeRecord',
                    'OffboardingProcess',
                  ],
                },
              }
            : { actorUserId: actor.userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          actorUserId: true,
          actorEmail: true,
          createdAt: true,
        },
      }),
      canViewCompanyPayroll
        ? this.prisma.payrollRun.findMany({
            orderBy: [{ year: 'desc' }, { month: 'desc' }],
            take: 6,
            select: {
              id: true,
              month: true,
              year: true,
              status: true,
              totalEmployees: true,
              totalGross: true,
              totalDeductions: true,
              totalNetPay: true,
              finalizedAt: true,
            },
          })
        : Promise.resolve([]),
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: today } },
        orderBy: { date: 'asc' },
        take: 5,
      }),
    ]);

    const presentToday = todayAttendance.filter(
      (r) =>
        r.status === AttendanceStatus.PRESENT ||
        r.status === AttendanceStatus.LATE ||
        r.status === AttendanceStatus.HALF_DAY,
    ).length;
    const onLeaveToday = todayAttendance.filter((r) => r.status === AttendanceStatus.ON_LEAVE).length;
    const isWeeklyOff = await this.isWeeklyOff(today);
    const isHoliday = holidays.some((h) => h.date.getTime() === today.getTime());
    const absentToday =
      isWeeklyOff || isHoliday ? 0 : Math.max(0, activeEmployees - presentToday - onLeaveToday);

    const deptIds = departmentGroups.map((d) => d.departmentId);
    const departments = await this.prisma.department.findMany({
      where: { id: { in: deptIds } },
      select: { id: true, name: true, code: true },
    });
    const deptName = new Map(departments.map((d) => [d.id, d]));
    const departmentDistribution = departmentGroups
      .map((g) => ({
        id: g.departmentId,
        name: deptName.get(g.departmentId)?.name ?? 'Unassigned',
        code: deptName.get(g.departmentId)?.code ?? '',
        count: g._count.id,
      }))
      .sort((a, b) => b.count - a.count);

    const trendMap = new Map<string, { present: number; late: number; onLeave: number }>();
    for (let i = 0; i < 14; i++) {
      trendMap.set(addDays(trendStart, i).toISOString().slice(0, 10), {
        present: 0,
        late: 0,
        onLeave: 0,
      });
    }
    for (const rec of trendRecords) {
      const key = rec.attendanceDate.toISOString().slice(0, 10);
      const entry = trendMap.get(key);
      if (!entry) continue;
      if (rec.status === AttendanceStatus.LATE) entry.late += 1;
      if (
        rec.status === AttendanceStatus.PRESENT ||
        rec.status === AttendanceStatus.LATE ||
        rec.status === AttendanceStatus.HALF_DAY
      ) {
        entry.present += 1;
      }
      if (rec.status === AttendanceStatus.ON_LEAVE) entry.onLeave += 1;
    }
    const attendanceTrend = Array.from(trendMap.entries()).map(([date, v]) => ({
      date,
      ...v,
      absent: Math.max(0, activeEmployees - v.present - v.onLeave),
    }));

    const upcomingBirthdays = canViewBirthdays
      ? employees
          .filter((e) => e.dateOfBirth)
          .map((e) => ({
            id: e.id,
            name: `${e.firstName} ${e.lastName}`,
            department: e.department?.name ?? '',
            date: e.dateOfBirth as Date,
            daysAway: daysUntilAnnual(e.dateOfBirth as Date, today),
          }))
          .filter((e) => e.daysAway <= 30)
          .sort((a, b) => a.daysAway - b.daysAway)
          .slice(0, 8)
      : [];

    const upcomingAnniversaries = employees
      .map((e) => {
        const years = today.getUTCFullYear() - e.joiningDate.getUTCFullYear();
        return {
          id: e.id,
          name: `${e.firstName} ${e.lastName}`,
          department: e.department?.name ?? '',
          date: e.joiningDate,
          years,
          daysAway: daysUntilAnnual(e.joiningDate, today),
        };
      })
      .filter((e) => e.years > 0 && e.daysAway <= 30)
      .sort((a, b) => a.daysAway - b.daysAway)
      .slice(0, 8);

    const ytdNet = payrollRuns
      .filter((r) => r.year === today.getUTCFullYear())
      .filter(
        (r) =>
          r.status === PayrollRunStatus.FINALIZED || r.status === PayrollRunStatus.PAID,
      )
      .reduce((sum, r) => sum + Number(r.totalNetPay), 0);

    const selfEmployeeId = actor.employeeId;
    const [
      selfTodayAttendance,
      selfLeaveBalances,
      selfLatestPayslip,
      selfShift,
      selfPendingLeaves,
      unreadNotifications,
    ] = selfEmployeeId
      ? await Promise.all([
          this.prisma.attendanceRecord.findUnique({
            where: { employeeId_attendanceDate: { employeeId: selfEmployeeId, attendanceDate: today } },
            select: { status: true, checkInAt: true, checkOutAt: true, workedMinutes: true },
          }),
          this.prisma.leaveBalance.findMany({
            where: { employeeId: selfEmployeeId, year: today.getUTCFullYear() },
            include: { leaveType: { select: { code: true, name: true, isPaid: true } } },
            orderBy: { leaveType: { name: 'asc' } },
          }),
          this.prisma.payslip.findFirst({
            where: { employeeId: selfEmployeeId, isReversed: false },
            orderBy: [{ year: 'desc' }, { month: 'desc' }, { revision: 'desc' }],
            select: {
              id: true,
              payslipNumber: true,
              month: true,
              year: true,
              netSalary: true,
              grossEarnings: true,
            },
          }),
          this.prisma.employeeShiftAssignment.findFirst({
            where: {
              employeeId: selfEmployeeId,
              effectiveFrom: { lte: today },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
            },
            include: { shift: { select: { name: true, code: true, startTime: true, endTime: true } } },
            orderBy: { effectiveFrom: 'desc' },
          }),
          this.prisma.leaveRequest.count({
            where: {
              employeeId: selfEmployeeId,
              status: { in: [LeaveRequestStatus.PENDING_MANAGER, LeaveRequestStatus.PENDING_HR] },
            },
          }),
          this.prisma.notification.count({
            where: { userId: actor.userId, channel: NotificationChannel.IN_APP, readAt: null },
          }),
        ])
      : [null, [], null, null, 0, 0];

    const financeInsights =
      isFinanceUser(actor) || isHrAdmin(actor)
        ? await (async () => {
            const [pendingFnfCount, activeClients] = await Promise.all([
              this.prisma.offboardingProcess.count({
                where: { status: LifecycleStatus.IN_PROGRESS, fnfPayableAmount: null },
              }),
              this.prisma.client.findMany({
                where: { deletedAt: null, status: ClientStatus.ACTIVE },
                select: { monthlyRetainer: true },
              }),
            ]);
            const activeClientRetainerMonthly = activeClients.reduce(
              (s, c) => s + Number(c.monthlyRetainer ?? 0),
              0,
            );
            return {
              runsPendingPayment: payrollRuns.filter((r) => r.status === PayrollRunStatus.FINALIZED).length,
              runsPendingApprovalOrFinalization: payrollRuns.filter((r) =>
                ['DRAFT', 'PREVIEWED', 'APPROVED'].includes(r.status),
              ).length,
              pendingFnfCount,
              activeClientRetainerMonthly: activeClientRetainerMonthly.toFixed(2),
            };
          })()
        : null;

    const managerInsights =
      isManagerUser(actor) || isHrAdmin(actor)
        ? await (async () => {
            const [pendingReviews, activeClientAssignments] = await Promise.all([
              this.prisma.performanceReview.count({
                where: {
                  status: { in: [ReviewStatus.DRAFT, ReviewStatus.SELF_SUBMITTED] },
                  ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
                },
              }),
              this.prisma.clientAssignment.count({
                where: {
                  isActive: true,
                  ...(visibleIds !== null ? { employeeId: { in: visibleIds } } : {}),
                },
              }),
            ]);
            return {
              teamHeadcount: activeEmployees,
              pendingReviews,
              activeClientAssignments,
            };
          })()
        : null;

    const activityActorIds = Array.from(
      new Set(recentActivities.map((a) => a.actorUserId).filter((v): v is string => Boolean(v))),
    );
    const activityUsers = activityActorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: activityActorIds } },
          select: {
            id: true,
            email: true,
            employee: { select: { firstName: true, lastName: true } },
            userRole: { select: { role: { select: { name: true } } } },
          },
        })
      : [];
    const activityUserById = new Map(activityUsers.map((u) => [u.id, u]));
    const enrichedActivities = recentActivities.map((a) => {
      const u = a.actorUserId ? activityUserById.get(a.actorUserId) : undefined;
      const actorName = u?.employee
        ? [u.employee.firstName, u.employee.lastName].filter(Boolean).join(' ').trim()
        : '';
      return {
        ...a,
        actorName: actorName || a.actorEmail || 'System',
        actorRole: u?.userRole?.role?.name ?? null,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      date: todayIso,
      timezone: tz,
      scope: visibleIds === null ? 'ALL' : 'RESTRICTED',
      kpis: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        presentToday,
        absentToday,
        onLeaveToday,
        newJoinersThisMonth: newJoiners,
        pendingLeaveApprovals,
        pendingAdjustments,
        openPositions,
      },
      attendanceTrend,
      departmentDistribution,
      payrollOverview: {
        currentPeriod: payrollRuns[0] ?? null,
        ytdNet: ytdNet.toFixed(2),
        runs: payrollRuns,
      },
      selfService: selfEmployeeId
        ? {
            todayAttendance: selfTodayAttendance,
            shift: selfShift?.shift ?? null,
            leaveBalances: selfLeaveBalances.map((b) => ({
              code: b.leaveType.code,
              name: b.leaveType.name,
              allocated: b.allocatedDays.toString(),
              used: b.usedDays.toString(),
              available: b.availableDays.toString(),
            })),
            latestPayslip: selfLatestPayslip
              ? {
                  ...selfLatestPayslip,
                  netSalary: selfLatestPayslip.netSalary.toString(),
                  grossEarnings: selfLatestPayslip.grossEarnings.toString(),
                }
              : null,
            pendingLeaveRequests: selfPendingLeaves,
            unreadNotifications,
          }
        : null,
      financeInsights,
      managerInsights,
      upcomingBirthdays,
      upcomingAnniversaries,
      upcomingHolidays: holidays,
      pendingApprovals: {
        leaves: leaveRequests,
        adjustments: adjustmentRequests,
      },
      recentActivities: enrichedActivities,
    };
  }

  private async isWeeklyOff(date: Date): Promise<boolean> {
    const company = await this.prisma.companySetting.findFirst();
    const days = Array.isArray(company?.workingDays)
      ? (company?.workingDays as number[])
      : [1, 2, 3, 4, 5];
    return !days.includes(date.getUTCDay());
  }
}

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get()
  @RequirePermissions({ module: 'dashboard', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get role-aware HR dashboard metrics from live database records' })
  @ApiQuery({ name: 'date', required: false, example: '2026-11-28' })
  @ApiQuery({ name: 'departmentId', required: false })
  get(
    @CurrentUser() actor: AuthUserContext,
    @Query('date') date?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.service.getDashboard(actor, date, departmentId);
  }
}

@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
