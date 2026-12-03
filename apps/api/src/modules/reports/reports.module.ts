import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  AssetStatus,
  AttendanceStatus,
  EmploymentStatus,
  LeaveRequestStatus,
  PermissionAction,
  Prisma,
  ReviewStatus,
} from '@prisma/client';
import { stringify } from 'csv-stringify/sync';
import { Response } from 'express';
import PDFDocument from 'pdfkit';
import { buildXlsxBuffer } from '../../common/export/xlsx-writer';
import { getWorkforceLogoPath, registerWorkforcePdfFonts } from '../../common/pdf/pdf-assets';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AuthUserContext,
  CurrentUser,
  HierarchyScopeService,
  RequirePermissions,
  isEmployeeUser,
  isFinanceUser,
  isHrAdmin,
  isManagerUser,
} from '../../common/security/rbac';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';

interface ReportResult {
  title: string;
  generatedAt: string;
  filters: Record<string, string | undefined>;
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, string | number>>;
  summary: Array<{ label: string; value: string | number }>;
}

function monthRange(year: number, month?: number): { from: Date; to: Date } {
  const m = month ?? new Date().getUTCMonth();
  const from = new Date(Date.UTC(year, m, 1));
  const to = new Date(Date.UTC(year, m + 1, 0));
  return { from, to };
}

function money(value: Prisma.Decimal | number | string): string {
  return Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
  ) {}

  async getReport(
    type: string,
    params: {
      from?: string;
      to?: string;
      year?: string;
      departmentId?: string;
      employeeId?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: string;
    },
    actor: AuthUserContext,
  ): Promise<ReportResult> {
    const year = params.year ? Number(params.year) : new Date().getUTCFullYear();
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'reports',
      PermissionAction.READ,
    );
    let result: ReportResult;
    switch (type) {
      case 'headcount':
        if (isEmployeeUser(actor)) {
          throw new ForbiddenException('Employees cannot access organization headcount reports');
        }
        result = await this.headcount(params.departmentId, visibleIds);
        break;
      case 'attendance':
        result = await this.attendance(params.from, params.to, params.departmentId, params.employeeId, visibleIds);
        break;
      case 'leave':
        result = await this.leave(year, params.departmentId, params.employeeId, visibleIds);
        break;
      case 'payroll':
        if (!isHrAdmin(actor) && !isFinanceUser(actor) && !isEmployeeUser(actor)) {
          throw new ForbiddenException('Not authorized to access payroll financial reports');
        }
        result = await this.payroll(year, actor, params.employeeId);
        break;
      case 'recruitment':
        if (!isHrAdmin(actor)) {
          throw new ForbiddenException('Only HR Admin can access recruitment pipeline reports');
        }
        result = await this.recruitment();
        break;
      case 'turnover':
        if (isEmployeeUser(actor)) {
          throw new ForbiddenException('Employees cannot access organization turnover reports');
        }
        result = await this.turnover(year, params.departmentId, visibleIds);
        break;
      case 'assets':
        if (!isHrAdmin(actor)) {
          throw new ForbiddenException('Only HR Admin can access company asset reports');
        }
        result = await this.assets();
        break;
      case 'performance':
        if (!isHrAdmin(actor) && !isManagerUser(actor)) {
          throw new ForbiddenException('Only HR Admin and Managers can access performance reports');
        }
        result = await this.performance(year, visibleIds);
        break;
      case 'clients':
        if (!isHrAdmin(actor) && !isFinanceUser(actor) && !isManagerUser(actor)) {
          throw new ForbiddenException('Not authorized to access client portfolio reports');
        }
        result = await this.clients(actor, params.departmentId, visibleIds);
        break;
      default:
        throw new Error(`Unknown report type: ${type}`);
    }

    let rows = result.rows;
    const term = params.search?.trim().toLowerCase();
    if (term) {
      rows = rows.filter((row) =>
        Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(term)),
      );
    }

    if (params.sortBy && result.columns.some((c) => c.key === params.sortBy)) {
      const key = params.sortBy;
      const dir = params.sortOrder === 'desc' ? -1 : 1;
      rows = [...rows].sort((a, b) => {
        const av = a[key] ?? '';
        const bv = b[key] ?? '';
        const an = Number(String(av).replace(/[^0-9.-]/g, ''));
        const bn = Number(String(bv).replace(/[^0-9.-]/g, ''));
        if (!Number.isNaN(an) && !Number.isNaN(bn) && typeof av === 'number' && typeof bv === 'number') {
          return (an - bn) * dir;
        }
        return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
      });
    }

    return {
      ...result,
      filters: {
        ...result.filters,
        employeeId: params.employeeId,
        search: params.search,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      },
      rows,
    };
  }

  private async headcount(departmentId?: string, visibleIds: string[] | null = null): Promise<ReportResult> {
    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        ...(visibleIds !== null ? { id: { in: visibleIds } } : {}),
        ...(departmentId ? { departmentId } : {}),
      },
      select: {
        departmentId: true,
        employmentStatus: true,
        department: { select: { name: true, code: true } },
      },
    });
    const byDept = new Map<string, { name: string; code: string; total: number; active: number; probation: number; notice: number; inactive: number }>();
    for (const e of employees) {
      const key = e.departmentId;
      const row = byDept.get(key) ?? {
        name: e.department.name,
        code: e.department.code,
        total: 0,
        active: 0,
        probation: 0,
        notice: 0,
        inactive: 0,
      };
      row.total += 1;
      if (e.employmentStatus === EmploymentStatus.ACTIVE) row.active += 1;
      else if (e.employmentStatus === EmploymentStatus.PROBATION) row.probation += 1;
      else if (e.employmentStatus === EmploymentStatus.NOTICE_PERIOD) row.notice += 1;
      else row.inactive += 1;
      byDept.set(key, row);
    }
    const rows = Array.from(byDept.values())
      .sort((a, b) => b.total - a.total)
      .map((r) => ({
        department: `${r.name} (${r.code})`,
        total: r.total,
        active: r.active,
        probation: r.probation,
        notice: r.notice,
        inactive: r.inactive,
      }));
    return {
      title: 'Employee Headcount by Department',
      generatedAt: new Date().toISOString(),
      filters: { departmentId },
      columns: [
        { key: 'department', label: 'Department' },
        { key: 'total', label: 'Total', align: 'right' },
        { key: 'active', label: 'Active', align: 'right' },
        { key: 'probation', label: 'Probation', align: 'right' },
        { key: 'notice', label: 'Notice period', align: 'right' },
        { key: 'inactive', label: 'Inactive', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Total employees', value: employees.length },
        { label: 'Active', value: employees.filter((e) => e.employmentStatus === EmploymentStatus.ACTIVE).length },
        { label: 'Departments', value: rows.length },
      ],
    };
  }

  private async attendance(
    from?: string,
    to?: string,
    departmentId?: string,
    employeeId?: string,
    visibleIds: string[] | null = null,
  ): Promise<ReportResult> {
    const now = new Date();
    const range = monthRange(now.getUTCFullYear(), now.getUTCMonth());
    const start = from ? new Date(`${from}T00:00:00.000Z`) : range.from;
    const end = to ? new Date(`${to}T23:59:59.999Z`) : range.to;

    const scopedIds =
      employeeId && (visibleIds === null || visibleIds.includes(employeeId))
        ? [employeeId]
        : employeeId
          ? []
          : visibleIds;

    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        attendanceDate: { gte: start, lte: end },
        ...(scopedIds !== null ? { employeeId: { in: scopedIds } } : {}),
        ...(departmentId ? { employee: { departmentId } } : {}),
      },
      include: {
        employee: {
          select: {
            employeeCode: true,
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    const byEmployee = new Map<string, { code: string; name: string; department: string; present: number; late: number; absent: number; leave: number; worked: number; overtime: number }>();
    for (const r of records) {
      const key = r.employeeId;
      const row = byEmployee.get(key) ?? {
        code: r.employee.employeeCode,
        name: `${r.employee.firstName} ${r.employee.lastName}`,
        department: r.employee.department.name,
        present: 0,
        late: 0,
        absent: 0,
        leave: 0,
        worked: 0,
        overtime: 0,
      };
      if (
        r.status === AttendanceStatus.PRESENT ||
        r.status === AttendanceStatus.HALF_DAY
      ) {
        row.present += 1;
      }
      if (r.status === AttendanceStatus.LATE) row.late += 1;
      if (r.status === AttendanceStatus.ABSENT) row.absent += 1;
      if (r.status === AttendanceStatus.ON_LEAVE) row.leave += 1;
      row.worked += r.workedMinutes;
      row.overtime += r.overtimeMinutes;
      byEmployee.set(key, row);
    }

    const rows = Array.from(byEmployee.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({
        employee: `${r.name} (${r.code})`,
        department: r.department,
        present: r.present,
        late: r.late,
        absent: r.absent,
        leave: r.leave,
        workedHours: (r.worked / 60).toFixed(1),
        overtimeHours: (r.overtime / 60).toFixed(1),
      }));

    return {
      title: 'Attendance Summary',
      generatedAt: new Date().toISOString(),
      filters: { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10), departmentId },
      columns: [
        { key: 'employee', label: 'Employee' },
        { key: 'department', label: 'Department' },
        { key: 'present', label: 'Present', align: 'right' },
        { key: 'late', label: 'Late', align: 'right' },
        { key: 'absent', label: 'Absent', align: 'right' },
        { key: 'leave', label: 'On leave', align: 'right' },
        { key: 'workedHours', label: 'Worked hrs', align: 'right' },
        { key: 'overtimeHours', label: 'OT hrs', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Employees', value: rows.length },
        { label: 'Attendance records', value: records.length },
        {
          label: 'Present records',
          value: records.filter(
            (r) =>
              r.status === AttendanceStatus.PRESENT ||
              r.status === AttendanceStatus.LATE ||
              r.status === AttendanceStatus.HALF_DAY,
          ).length,
        },
      ],
    };
  }

  private async leave(
    year: number,
    departmentId?: string,
    employeeId?: string,
    visibleIds: string[] | null = null,
  ): Promise<ReportResult> {
    const scopedIds =
      employeeId && (visibleIds === null || visibleIds.includes(employeeId))
        ? [employeeId]
        : employeeId
          ? []
          : visibleIds;
    const [balances, types, pending] = await Promise.all([
      this.prisma.leaveBalance.findMany({
        where: {
          year,
          ...(scopedIds !== null ? { employeeId: { in: scopedIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
        include: { leaveType: { select: { name: true } } },
      }),
      this.prisma.leaveType.findMany({ where: { isActive: true } }),
      this.prisma.leaveRequest.groupBy({
        by: ['leaveTypeId'],
        where: {
          status: { in: [LeaveRequestStatus.PENDING_MANAGER, LeaveRequestStatus.PENDING_HR] },
          startDate: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) },
          ...(scopedIds !== null ? { employeeId: { in: scopedIds } } : {}),
          ...(departmentId ? { employee: { departmentId } } : {}),
        },
        _sum: { totalDays: true },
      }),
    ]);

    const rows = types.map((t) => {
      const relevant = balances.filter((b) => b.leaveTypeId === t.id);
      const used = relevant.reduce((s, b) => s + Number(b.usedDays), 0);
      const available = relevant.reduce((s, b) => s + Number(b.availableDays), 0);
      const allocated = relevant.reduce((s, b) => s + Number(b.allocatedDays), 0);
      const pendingDays = pending.find((p) => p.leaveTypeId === t.id)?._sum.totalDays;
      return {
        leaveType: t.name,
        employees: relevant.length,
        allocated: allocated.toFixed(1),
        used: used.toFixed(1),
        pending: Number(pendingDays ?? 0).toFixed(1),
        available: available.toFixed(1),
        utilization: allocated > 0 ? `${((used / allocated) * 100).toFixed(1)}%` : '0.0%',
      };
    });

    return {
      title: `Leave Utilisation ${year}`,
      generatedAt: new Date().toISOString(),
      filters: { year: String(year), departmentId },
      columns: [
        { key: 'leaveType', label: 'Leave type' },
        { key: 'employees', label: 'Employees', align: 'right' },
        { key: 'allocated', label: 'Allocated', align: 'right' },
        { key: 'used', label: 'Used', align: 'right' },
        { key: 'pending', label: 'Pending', align: 'right' },
        { key: 'available', label: 'Available', align: 'right' },
        { key: 'utilization', label: 'Utilisation', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Leave types', value: rows.length },
        { label: 'Total used days', value: rows.reduce((s, r) => s + Number(r.used), 0).toFixed(1) },
        { label: 'Total available days', value: rows.reduce((s, r) => s + Number(r.available), 0).toFixed(1) },
      ],
    };
  }

  private async payroll(year: number, actor: AuthUserContext, employeeId?: string): Promise<ReportResult> {
    if (!isHrAdmin(actor) && !isFinanceUser(actor)) {
      const ownSlips = await this.prisma.payslip.findMany({
        where: {
          employeeId: actor.employeeId ?? '00000000-0000-0000-0000-000000000000',
          payrollRun: { year },
        },
        include: { payrollRun: { select: { month: true, year: true, status: true } } },
        orderBy: [{ payrollRun: { year: 'asc' } }, { payrollRun: { month: 'asc' } }],
      });
      const rows = ownSlips.map((s) => ({
        period: `${String(s.payrollRun.month).padStart(2, '0')}/${s.payrollRun.year}`,
        status: s.isReversed ? 'REVERSED' : s.payrollRun.status,
        employees: 1,
        gross: money(s.grossEarnings),
        deductions: money(s.totalDeductions),
        net: money(s.netSalary),
      }));
      return {
        title: `My Payslips Summary ${year}`,
        generatedAt: new Date().toISOString(),
        filters: { year: String(year) },
        columns: [
          { key: 'period', label: 'Period' },
          { key: 'status', label: 'Status' },
          { key: 'employees', label: 'Count', align: 'right' },
          { key: 'gross', label: 'Gross (INR)', align: 'right' },
          { key: 'deductions', label: 'Deductions (INR)', align: 'right' },
          { key: 'net', label: 'Net (INR)', align: 'right' },
        ],
        rows,
        summary: [
          { label: 'Payslips', value: ownSlips.length },
          { label: 'Total gross', value: `INR ${money(ownSlips.reduce((s, r) => s + Number(r.grossEarnings), 0))}` },
          { label: 'Total net', value: `INR ${money(ownSlips.reduce((s, r) => s + Number(r.netSalary), 0))}` },
        ],
      };
    }

    if (employeeId) {
      const empSlips = await this.prisma.payslip.findMany({
        where: { employeeId, year },
        include: {
          employee: { select: { employeeCode: true, firstName: true, lastName: true } },
          payrollRun: { select: { status: true } },
        },
        orderBy: [{ month: 'asc' }, { revision: 'asc' }],
      });
      const rows = empSlips.map((s) => ({
        period: `${String(s.month).padStart(2, '0')}/${s.year} (R${s.revision})`,
        employee: `${s.employee.firstName} ${s.employee.lastName} (${s.employee.employeeCode})`,
        status: s.isReversed ? 'REVERSED' : s.payrollRun.status,
        gross: money(s.grossEarnings),
        deductions: money(s.totalDeductions),
        net: money(s.netSalary),
      }));
      return {
        title: `Employee Payroll Statement ${year}`,
        generatedAt: new Date().toISOString(),
        filters: { year: String(year), employeeId },
        columns: [
          { key: 'period', label: 'Period' },
          { key: 'employee', label: 'Employee' },
          { key: 'status', label: 'Status' },
          { key: 'gross', label: 'Gross (INR)', align: 'right' },
          { key: 'deductions', label: 'Deductions (INR)', align: 'right' },
          { key: 'net', label: 'Net (INR)', align: 'right' },
        ],
        rows,
        summary: [
          { label: 'Payslips', value: empSlips.length },
          { label: 'Gross total', value: `INR ${money(empSlips.filter((s) => !s.isReversed).reduce((sum, r) => sum + Number(r.grossEarnings), 0))}` },
          { label: 'Net total', value: `INR ${money(empSlips.filter((s) => !s.isReversed).reduce((sum, r) => sum + Number(r.netSalary), 0))}` },
        ],
      };
    }

    const runs = await this.prisma.payrollRun.findMany({
      where: { year },
      orderBy: [{ month: 'asc' }, { revision: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
    const rows = runs.map((r) => ({
      period: `${String(r.month).padStart(2, '0')}/${r.year}${r.revision > 1 ? ` (R${r.revision})` : ''}`,
      status: r.status,
      employees: r._count.items,
      gross: money(r.totalGross),
      deductions: money(r.totalDeductions),
      net: money(r.totalNetPay),
    }));
    return {
      title: `Payroll Expenditure ${year}`,
      generatedAt: new Date().toISOString(),
      filters: { year: String(year) },
      columns: [
        { key: 'period', label: 'Period' },
        { key: 'status', label: 'Status' },
        { key: 'employees', label: 'Employees', align: 'right' },
        { key: 'gross', label: 'Gross (INR)', align: 'right' },
        { key: 'deductions', label: 'Deductions (INR)', align: 'right' },
        { key: 'net', label: 'Net (INR)', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Payroll runs', value: runs.length },
        { label: 'Total gross', value: `INR ${money(runs.reduce((s, r) => s + Number(r.totalGross), 0))}` },
        { label: 'Total net paid', value: `INR ${money(runs.filter((r) => [ 'FINALIZED', 'PAID' ].includes(r.status)).reduce((s, r) => s + Number(r.totalNetPay), 0))}` },
      ],
    };
  }

  private async recruitment(): Promise<ReportResult> {
    const jobs = await this.prisma.jobOpening.findMany({
      include: {
        department: { select: { name: true } },
        _count: { select: { candidates: true, interviews: true, offers: true } },
        candidates: { where: { stage: 'HIRED' }, select: { id: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const rows = jobs.map((j) => ({
      code: j.code,
      title: j.title,
      department: j.department.name,
      status: j.status,
      openings: j.openPositions,
      candidates: j._count.candidates,
      interviews: j._count.interviews,
      offers: j._count.offers,
      hires: j.candidates.length,
    }));
    return {
      title: 'Recruitment Pipeline Report',
      generatedAt: new Date().toISOString(),
      filters: {},
      columns: [
        { key: 'code', label: 'Job code' },
        { key: 'title', label: 'Title' },
        { key: 'department', label: 'Department' },
        { key: 'status', label: 'Status' },
        { key: 'openings', label: 'Openings', align: 'right' },
        { key: 'candidates', label: 'Candidates', align: 'right' },
        { key: 'interviews', label: 'Interviews', align: 'right' },
        { key: 'offers', label: 'Offers', align: 'right' },
        { key: 'hires', label: 'Hired', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Job openings', value: rows.length },
        { label: 'Open positions', value: jobs.filter((j) => j.status === 'OPEN').reduce((s, j) => s + j.openPositions, 0) },
        { label: 'Total hires', value: rows.reduce((s, r) => s + r.hires, 0) },
      ],
    };
  }

  private async turnover(
    year: number,
    departmentId?: string,
    visibleIds: string[] | null = null,
  ): Promise<ReportResult> {
    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        ...(visibleIds !== null ? { id: { in: visibleIds } } : {}),
        ...(departmentId ? { departmentId } : {}),
      },
      select: { joiningDate: true, exitDate: true },
    });
    const months = Array.from({ length: 12 }, (_, i) => i);
    let running = employees.filter(
      (e) => e.joiningDate < new Date(Date.UTC(year, 0, 1)) && (!e.exitDate || e.exitDate >= new Date(Date.UTC(year, 0, 1))),
    ).length;
    const rows = months.map((m) => {
      const joiners = employees.filter(
        (e) => e.joiningDate >= new Date(Date.UTC(year, m, 1)) && e.joiningDate <= new Date(Date.UTC(year, m + 1, 0)),
      ).length;
      const exits = employees.filter(
        (e) => e.exitDate && e.exitDate >= new Date(Date.UTC(year, m, 1)) && e.exitDate <= new Date(Date.UTC(year, m + 1, 0)),
      ).length;
      const closing = running + joiners - exits;
      const attrition = running > 0 ? (exits / running) * 100 : 0;
      running = closing;
      return {
        month: new Date(Date.UTC(year, m, 1)).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' }),
        opening: running - joiners + exits,
        joiners,
        exits,
        closing,
        attrition: `${attrition.toFixed(1)}%`,
      };
    });
    return {
      title: `Employee Turnover ${year}`,
      generatedAt: new Date().toISOString(),
      filters: { year: String(year), departmentId },
      columns: [
        { key: 'month', label: 'Month' },
        { key: 'opening', label: 'Opening', align: 'right' },
        { key: 'joiners', label: 'Joiners', align: 'right' },
        { key: 'exits', label: 'Exits', align: 'right' },
        { key: 'closing', label: 'Closing', align: 'right' },
        { key: 'attrition', label: 'Attrition', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Joiners', value: rows.reduce((s, r) => s + r.joiners, 0) },
        { label: 'Exits', value: rows.reduce((s, r) => s + r.exits, 0) },
        { label: 'Closing headcount', value: rows[rows.length - 1]?.closing ?? 0 },
      ],
    };
  }

  private async assets(): Promise<ReportResult> {
    const categories = await this.prisma.assetCategory.findMany({
      include: { assets: true },
      orderBy: { name: 'asc' },
    });
    const rows = categories.map((c) => ({
      category: c.name,
      total: c.assets.length,
      available: c.assets.filter((a) => a.status === AssetStatus.AVAILABLE).length,
      allocated: c.assets.filter((a) => a.status === AssetStatus.ALLOCATED).length,
      maintenance: c.assets.filter((a) => a.status === AssetStatus.MAINTENANCE).length,
      retired: c.assets.filter((a) => a.status === AssetStatus.RETIRED).length,
      value: money(c.assets.reduce((s, a) => s + Number(a.purchaseCost ?? 0), 0)),
    }));
    return {
      title: 'Asset Allocation Report',
      generatedAt: new Date().toISOString(),
      filters: {},
      columns: [
        { key: 'category', label: 'Category' },
        { key: 'total', label: 'Total', align: 'right' },
        { key: 'available', label: 'Available', align: 'right' },
        { key: 'allocated', label: 'Allocated', align: 'right' },
        { key: 'maintenance', label: 'Maintenance', align: 'right' },
        { key: 'retired', label: 'Retired', align: 'right' },
        { key: 'value', label: 'Book value (INR)', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Total assets', value: rows.reduce((s, r) => s + r.total, 0) },
        { label: 'Allocated', value: rows.reduce((s, r) => s + r.allocated, 0) },
        { label: 'Total book value', value: `INR ${money(rows.reduce((s, r) => s + Number(r.value.replace(/,/g, '')), 0))}` },
      ],
    };
  }

  private async performance(year: number, visibleIds: string[] | null = null): Promise<ReportResult> {
    const cycles = await this.prisma.performanceCycle.findMany({
      where: {
        startDate: { gte: new Date(Date.UTC(year, 0, 1)) },
        endDate: { lte: new Date(Date.UTC(year, 11, 31)) },
      },
      include: {
        reviews: visibleIds !== null ? { where: { employeeId: { in: visibleIds } } } : true,
      },
      orderBy: { startDate: 'asc' },
    });
    const rows = cycles.map((c) => {
      const completed = c.reviews.filter((r) => r.status === ReviewStatus.COMPLETED);
      const avg = (values: Array<Prisma.Decimal | null>) => {
        const nums = values.filter((v): v is Prisma.Decimal => v !== null).map(Number);
        return nums.length ? (nums.reduce((s, n) => s + n, 0) / nums.length).toFixed(2) : '—';
      };
      return {
        cycle: c.name,
        type: c.cycleType,
        reviews: c.reviews.length,
        completed: completed.length,
        avgSelf: avg(c.reviews.map((r) => r.selfRating)),
        avgManager: avg(c.reviews.map((r) => r.managerRating)),
        avgFinal: avg(c.reviews.map((r) => r.finalRating)),
      };
    });
    return {
      title: `Performance Review Outcomes ${year}`,
      generatedAt: new Date().toISOString(),
      filters: { year: String(year) },
      columns: [
        { key: 'cycle', label: 'Cycle' },
        { key: 'type', label: 'Type' },
        { key: 'reviews', label: 'Reviews', align: 'right' },
        { key: 'completed', label: 'Completed', align: 'right' },
        { key: 'avgSelf', label: 'Avg self', align: 'right' },
        { key: 'avgManager', label: 'Avg manager', align: 'right' },
        { key: 'avgFinal', label: 'Avg final', align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Cycles', value: rows.length },
        { label: 'Reviews', value: rows.reduce((s, r) => s + r.reviews, 0) },
        { label: 'Completed', value: rows.reduce((s, r) => s + r.completed, 0) },
      ],
    };
  }

  private async clients(
    actor: AuthUserContext,
    departmentId?: string,
    visibleIds: string[] | null = null,
  ): Promise<ReportResult> {
    const canSeeBilling = isHrAdmin(actor) || isFinanceUser(actor);
    const list = await this.prisma.client.findMany({
      where: {
        deletedAt: null,
        ...(departmentId
          ? { projects: { some: { departmentId, deletedAt: null } } }
          : {}),
        ...(visibleIds !== null
          ? {
              OR: [
                { assignments: { some: { employeeId: { in: visibleIds }, isActive: true } } },
                ...(actor.departmentId
                  ? [{ projects: { some: { departmentId: actor.departmentId, deletedAt: null } } }]
                  : []),
              ],
            }
          : {}),
      },
      include: {
        _count: {
          select: {
            projects: { where: { deletedAt: null } },
            assignments: { where: { isActive: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const rows = list.map((c) => ({
      code: c.code,
      name: c.name,
      industry: c.industry || 'Enterprise',
      contact: c.contactPerson,
      projects: c._count.projects,
      assignedStaff: c._count.assignments,
      retainer: canSeeBilling && c.monthlyRetainer ? money(c.monthlyRetainer) : 'Restricted',
      status: c.status,
    }));

    const totalMonthlyRetainer = canSeeBilling
      ? list.reduce((s, c) => s + Number(c.monthlyRetainer ?? 0), 0)
      : 0;

    return {
      title: 'Client Portfolio & Engagement Allocation',
      generatedAt: new Date().toISOString(),
      filters: { departmentId },
      columns: [
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Client Name' },
        { key: 'industry', label: 'Industry' },
        { key: 'contact', label: 'Contact' },
        { key: 'projects', label: 'Projects', align: 'right' },
        { key: 'assignedStaff', label: 'Assigned Staff', align: 'right' },
        { key: 'retainer', label: 'Monthly Retainer (INR)', align: 'right' },
        { key: 'status', label: 'Status' },
      ],
      rows,
      summary: [
        { label: 'Total clients', value: list.length },
        { label: 'Active clients', value: list.filter((c) => c.status === 'ACTIVE').length },
        {
          label: 'Total retainer',
          value: canSeeBilling ? `INR ${money(totalMonthlyRetainer)}` : 'Restricted',
        },
      ],
    };
  }

  async exportCsv(
    type: string,
    params: Record<string, string | undefined>,
    actor: AuthUserContext,
  ): Promise<string> {
    const report = await this.getReport(type, params, actor);
    return stringify(
      report.rows.map((row) => {
        const out: Record<string, string | number> = {};
        for (const col of report.columns) out[col.label] = row[col.key] ?? '';
        return out;
      }),
      { header: true },
    );
  }

  async exportXlsx(
    type: string,
    params: Record<string, string | undefined>,
    actor: AuthUserContext,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const report = await this.getReport(type, params, actor);
    const buffer = buildXlsxBuffer({
      sheetName: type.toUpperCase(),
      title: report.title,
      columns: report.columns,
      rows: report.rows,
      summary: report.summary,
    });
    return {
      buffer,
      fileName: `workforceos-${type}-${new Date().toISOString().slice(0, 10)}.xlsx`,
    };
  }

  async exportPdf(
    type: string,
    params: Record<string, string | undefined>,
    actor: AuthUserContext,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const report = await this.getReport(type, params, actor);
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    const fonts = registerWorkforcePdfFonts(doc);
    const logoPath = getWorkforceLogoPath('mark');
    if (logoPath) {
      doc.image(logoPath, 36, 32, { fit: [26, 26] });
    }
    const headerX = logoPath ? 70 : 36;
    doc.font(fonts.bold).fontSize(15).fillColor('#0F172A').text(report.title, headerX, 32);
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor('#64748B')
      .text(
        `Generated ${new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST · WorkforceOS`,
        headerX,
        50,
      );
    doc.y = 72;

    const pageWidth = doc.page.width - 72;
    const colWidth = pageWidth / Math.max(1, report.columns.length);
    let y = doc.y;
    doc.font(fonts.bold).fontSize(8).fillColor('#0F172A');
    report.columns.forEach((col, i) => {
      doc.text(col.label, 36 + i * colWidth, y, { width: colWidth - 4, align: col.align ?? 'left' });
    });
    y += 14;
    doc.moveTo(36, y).lineTo(36 + pageWidth, y).strokeColor('#E2E8F0').stroke();
    y += 6;

    doc.font(fonts.regular);
    for (const row of report.rows) {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 36;
      }
      doc.fillColor('#334155');
      report.columns.forEach((col, i) => {
        doc.text(String(row[col.key] ?? ''), 36 + i * colWidth, y, {
          width: colWidth - 4,
          align: col.align ?? 'left',
        });
      });
      y += 14;
    }

    doc.end();
    const buffer = await done;
    return { buffer, fileName: `workforceos-${type}-${new Date().toISOString().slice(0, 10)}.pdf` };
  }
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get()
  @RequirePermissions({ module: 'reports', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get a filtered and sorted report dataset by type' })
  @ApiQuery({ name: 'type', required: true, enum: ['headcount', 'attendance', 'leave', 'payroll', 'recruitment', 'turnover', 'assets', 'performance', 'clients'] })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'departmentId', required: false })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false })
  report(
    @Query('type') type: string,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('year') year: string | undefined,
    @Query('departmentId') departmentId: string | undefined,
    @Query('employeeId') employeeId: string | undefined,
    @Query('search') search: string | undefined,
    @Query('sortBy') sortBy: string | undefined,
    @Query('sortOrder') sortOrder: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.service.getReport(
      type || 'headcount',
      { from, to, year, departmentId, employeeId, search, sortBy, sortOrder },
      actor,
    );
  }

  @Get('export')
  @RequirePermissions({ module: 'reports', action: PermissionAction.EXPORT })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Export a report as CSV, XLSX (Excel), or PDF' })
  async export(
    @Query('type') type: string,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf',
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('year') year: string | undefined,
    @Query('departmentId') departmentId: string | undefined,
    @Query('employeeId') employeeId: string | undefined,
    @Query('search') search: string | undefined,
    @Query('sortBy') sortBy: string | undefined,
    @Query('sortOrder') sortOrder: string | undefined,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const params = { from, to, year, departmentId, employeeId, search, sortBy, sortOrder };
    if (format === 'pdf') {
      const { buffer, fileName } = await this.service.exportPdf(type, params, actor);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return new StreamableFile(buffer);
    }
    if (format === 'xlsx') {
      const { buffer, fileName } = await this.service.exportXlsx(type, params, actor);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return new StreamableFile(buffer);
    }
    const csv = await this.service.exportCsv(type, params, actor);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="workforceos-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
    return csv;
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
