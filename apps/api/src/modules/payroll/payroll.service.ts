import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  LeaveRequestStatus,
  PaymentStatus,
  PayrollDivisorPolicy,
  PayrollRunStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  SalaryCalculationType,
  SalaryComponentType,
} from '@prisma/client';
import Decimal from 'decimal.js';
import { maskBankAccount } from '@workforceos/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, hasPermission, isHrAdmin } from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';
import {
  EpfRuleConfig,
  EsiRuleConfig,
  PtRuleConfig,
  TdsRuleConfig,
  calculateEmployeePayroll,
} from './payroll-calculator';
import {
  AddPayrollAdjustmentDto,
  AssignEmployeeSalaryDto,
  CreatePayrollRunDto,
  CreateSalaryComponentDto,
  CreateSalaryStructureDto,
  MarkPayrollPaidDto,
  ReversePayrollRunDto,
  UpsertStatutoryRuleDto,
  UpsertTaxDeclarationDto,
} from './payroll.dto';
import { PayrollPdfService } from './payroll-pdf.service';

function countCalendarOverlapDays(startA: Date, endA: Date, startB: Date, endB: Date): number {
  const s = startA > startB ? startA : startB;
  const e = endA < endB ? endA : endB;
  if (e < s) return 0;
  return Math.floor((e.getTime() - s.getTime()) / 86_400_000) + 1;
}

function countWorkingDays(
  start: Date,
  end: Date,
  workingDayNums: number[],
  holidaySet: Set<string>,
): number {
  if (end < start) return 0;
  let count = 0;
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const endUtc = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  while (cur <= endUtc) {
    const iso = cur.toISOString().slice(0, 10);
    if (workingDayNums.includes(cur.getUTCDay()) && !holidaySet.has(iso)) {
      count += 1;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

function computeFinancialYear(year: number, month: number): string {
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly pdfService: PayrollPdfService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  // =========================================================
  // COMPONENTS, STRUCTURES & STATUTORY RULES
  // =========================================================

  listComponents() {
    return this.prisma.salaryComponent.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });
  }

  async createComponent(dto: CreateSalaryComponentDto, actor: AuthUserContext) {
    const created = await this.prisma.salaryComponent.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        type: dto.type,
        calculationType: dto.calculationType,
        defaultValue: new Prisma.Decimal(dto.defaultValue),
        isTaxable: dto.isTaxable ?? true,
        isStatutory: dto.isStatutory ?? false,
        priority: dto.priority ?? 1,
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : null,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SALARY_COMPONENT_CREATED',
      entityType: 'SalaryComponent',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  listStructures() {
    return this.prisma.salaryStructure.findMany({
      include: {
        items: {
          include: { component: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { employeeAssignments: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createStructure(dto: CreateSalaryStructureDto, actor: AuthUserContext) {
    const created = await this.prisma.salaryStructure.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        description: dto.description,
        items: {
          create: dto.items.map((item) => ({
            componentId: item.componentId,
            calculationType: item.calculationType,
            value: new Prisma.Decimal(item.value),
            sortOrder: item.sortOrder ?? 1,
          })),
        },
      },
      include: { items: { include: { component: true } } },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SALARY_STRUCTURE_CREATED',
      entityType: 'SalaryStructure',
      entityId: created.id,
      afterData: created,
    });
    return created;
  }

  listStatutoryRules() {
    return this.prisma.payrollStatutoryRule.findMany({
      orderBy: [{ code: 'asc' }, { effectiveFrom: 'desc' }],
    });
  }

  async upsertStatutoryRule(dto: UpsertStatutoryRuleDto, actor: AuthUserContext) {
    const code = dto.code.trim().toUpperCase();
    const effFrom = new Date(dto.effectiveFrom);
    const rule = await this.prisma.payrollStatutoryRule.upsert({
      where: { code_effectiveFrom: { code, effectiveFrom: effFrom } },
      update: {
        name: dto.name.trim(),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        ruleConfig: dto.ruleConfig as Prisma.InputJsonValue,
        isActive: true,
      },
      create: {
        code,
        name: dto.name.trim(),
        effectiveFrom: effFrom,
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        ruleConfig: dto.ruleConfig as Prisma.InputJsonValue,
      },
    });
    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'STATUTORY_RULE_UPSERTED',
      entityType: 'PayrollStatutoryRule',
      entityId: rule.id,
      afterData: rule,
    });
    return rule;
  }

  async assignSalary(dto: AssignEmployeeSalaryDto, actor: AuthUserContext) {
    const structure = await this.prisma.salaryStructure.findUnique({
      where: { id: dto.salaryStructureId },
      include: { items: { include: { component: true }, orderBy: { sortOrder: 'asc' } } },
    });
    if (!structure) throw new NotFoundException('Salary structure not found');

    const annualCtc = new Decimal(dto.annualCtc).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (annualCtc.lessThanOrEqualTo(0)) {
      throw new BadRequestException('Annual CTC must be greater than zero');
    }
    const monthlyGross = annualCtc.div(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    // Build deterministic component snapshot using Decimal arithmetic
    const snapshot: Record<string, string> = {};
    let basicAmount = new Decimal(0);
    let allocatedTotal = new Decimal(0);

    for (const item of structure.items) {
      if (item.component.type !== SalaryComponentType.EARNING) continue;
      if (item.component.code === 'SPECIAL_ALLOWANCE') continue;

      const override = dto.componentOverrides?.[item.component.code];
      let val = new Decimal(0);
      if (override !== undefined) {
        val = new Decimal(override).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      } else if (item.calculationType === SalaryCalculationType.PERCENTAGE_OF_GROSS) {
        val = monthlyGross.times(item.value.toString()).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      } else if (item.calculationType === SalaryCalculationType.PERCENTAGE_OF_BASIC) {
        val = basicAmount.times(item.value.toString()).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      } else if (item.calculationType === SalaryCalculationType.FIXED) {
        val = new Decimal(item.value.toString()).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      }

      if (item.component.code === 'BASIC') {
        basicAmount = val;
      }
      snapshot[item.component.code] = val.toFixed(2);
      allocatedTotal = allocatedTotal.plus(val);
    }

    const specialAllowance = Decimal.max(new Decimal(0), monthlyGross.minus(allocatedTotal)).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP,
    );
    snapshot['SPECIAL_ALLOWANCE'] = specialAllowance.toFixed(2);

    const effFrom = new Date(dto.effectiveFrom);

    const assignment = await this.prisma.$transaction(async (tx) => {
      const openPrior = await tx.employeeSalaryAssignment.findMany({
        where: { employeeId: dto.employeeId, effectiveTo: null, effectiveFrom: { lt: effFrom } },
      });
      for (const prev of openPrior) {
        const dayBefore = new Date(effFrom);
        dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
        await tx.employeeSalaryAssignment.update({
          where: { id: prev.id },
          data: { effectiveTo: dayBefore },
        });
      }

      const createdAssignment = await tx.employeeSalaryAssignment.create({
        data: {
          employeeId: dto.employeeId,
          salaryStructureId: dto.salaryStructureId,
          effectiveFrom: effFrom,
          annualCtc: new Prisma.Decimal(annualCtc.toFixed(2)),
          monthlyGross: new Prisma.Decimal(monthlyGross.toFixed(2)),
          revisionReason: dto.revisionReason || 'Salary assignment / revision',
          taxRegime: dto.taxRegime || 'NEW',
          pfApplicable: dto.pfApplicable ?? true,
          esiApplicable: dto.esiApplicable ?? true,
          ptState: dto.ptState || 'KA',
          componentSnapshot: snapshot,
          createdByUserId: actor.userId,
        },
        include: { salaryStructure: true, employee: { select: { userId: true, firstName: true, lastName: true } } },
      });

      await tx.employmentHistory.create({
        data: {
          employeeId: dto.employeeId,
          effectiveDate: effFrom,
          changeType: openPrior.length > 0 ? 'SALARY_REVISION' : 'SALARY_ASSIGNED',
          remarks: `${dto.revisionReason || 'Compensation update'} — Annual CTC INR ${annualCtc.toFixed(2)}`,
          changedById: actor.userId,
        },
      });

      return createdAssignment;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'SALARY_ASSIGNED',
      entityType: 'EmployeeSalaryAssignment',
      entityId: assignment.id,
      afterData: {
        employeeId: dto.employeeId,
        effectiveFrom: dto.effectiveFrom,
        annualCtc: annualCtc.toFixed(2),
        monthlyGross: monthlyGross.toFixed(2),
      },
    });

    if (assignment.employee?.userId && this.notifications) {
      await this.notifications.notify({
        userId: assignment.employee.userId,
        category: 'PAYROLL',
        title: 'Compensation structure updated',
        message: `Your salary structure (${assignment.salaryStructure.name}) effective ${dto.effectiveFrom} has been updated.`,
        actionUrl: '/my-payslips',
        dedupeKey: `salary-rev:${assignment.id}`,
      });
    }

    return assignment;
  }

  async listTaxDeclarations(actor: AuthUserContext, employeeId?: string) {
    const scope = hasPermission(actor, 'payroll', PermissionAction.READ);
    if (!scope) throw new ForbiddenException('Not authorized to access tax declarations');
    const targetEmpId = scope === PermissionScope.ALL ? employeeId : actor.employeeId ?? '__none__';
    if (scope !== PermissionScope.ALL && employeeId && employeeId !== actor.employeeId) {
      throw new ForbiddenException('You can only view your own tax declarations');
    }
    return this.prisma.taxDeclaration.findMany({
      where: targetEmpId ? { employeeId: targetEmpId } : {},
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      },
      orderBy: { financialYear: 'desc' },
    });
  }

  async upsertTaxDeclaration(dto: UpsertTaxDeclarationDto, actor: AuthUserContext) {
    const targetEmpId = dto.employeeId ?? actor.employeeId;
    if (!targetEmpId) throw new BadRequestException('employeeId is required');
    const scope = hasPermission(actor, 'payroll', PermissionAction.UPDATE);
    const isAll = scope === PermissionScope.ALL || isHrAdmin(actor);
    if (!isAll && targetEmpId !== actor.employeeId) {
      throw new ForbiddenException('You can only update your own tax declaration');
    }

    const saved = await this.prisma.taxDeclaration.upsert({
      where: {
        employeeId_financialYear: {
          employeeId: targetEmpId,
          financialYear: dto.financialYear.trim(),
        },
      },
      update: {
        taxRegime: dto.taxRegime || 'NEW',
        section80C: new Prisma.Decimal(new Decimal(dto.section80C || '0').toFixed(2)),
        section80D: new Prisma.Decimal(new Decimal(dto.section80D || '0').toFixed(2)),
        hraExemption: new Prisma.Decimal(new Decimal(dto.hraExemption || '0').toFixed(2)),
        npsContribution: new Prisma.Decimal(new Decimal(dto.npsContribution || '0').toFixed(2)),
        otherExemptions: new Prisma.Decimal(new Decimal(dto.otherExemptions || '0').toFixed(2)),
        remarks: dto.remarks?.trim() || null,
        submittedByUserId: actor.userId,
      },
      create: {
        employeeId: targetEmpId,
        financialYear: dto.financialYear.trim(),
        taxRegime: dto.taxRegime || 'NEW',
        section80C: new Prisma.Decimal(new Decimal(dto.section80C || '0').toFixed(2)),
        section80D: new Prisma.Decimal(new Decimal(dto.section80D || '0').toFixed(2)),
        hraExemption: new Prisma.Decimal(new Decimal(dto.hraExemption || '0').toFixed(2)),
        npsContribution: new Prisma.Decimal(new Decimal(dto.npsContribution || '0').toFixed(2)),
        otherExemptions: new Prisma.Decimal(new Decimal(dto.otherExemptions || '0').toFixed(2)),
        remarks: dto.remarks?.trim() || null,
        submittedByUserId: actor.userId,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'TAX_DECLARATION_SAVED',
      entityType: 'TaxDeclaration',
      entityId: saved.id,
      afterData: saved,
    });
    return saved;
  }

  getEmployeeSalaryHistory(employeeId: string, actor: AuthUserContext) {
    const scope = hasPermission(actor, 'employee_financial', PermissionAction.READ);
    if (actor.employeeId !== employeeId && scope !== PermissionScope.ALL) {
      throw new ForbiddenException('Not authorized to view salary history');
    }
    return this.prisma.employeeSalaryAssignment.findMany({
      where: { employeeId },
      include: { salaryStructure: true },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  // =========================================================
  // PAYROLL RUNS, CALCULATIONS, FINALIZATION & PAYSLIPS
  // =========================================================

  listRuns() {
    return this.prisma.payrollRun.findMany({
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
  }

  async getRunDetails(runId: string) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: {
        items: {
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
            breakdowns: true,
            payslip: { select: { id: true, payslipNumber: true } },
          },
          orderBy: { employee: { employeeCode: 'asc' } },
        },
        adjustments: {
          include: {
            employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          },
        },
      },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    return run;
  }

  async createRun(dto: CreatePayrollRunDto, actor: AuthUserContext) {
    const activeExisting = await this.prisma.payrollRun.findFirst({
      where: {
        year: dto.year,
        month: dto.month,
        status: { not: PayrollRunStatus.REVERSED },
      },
    });
    if (activeExisting) {
      throw new BadRequestException(
        `An active payroll run already exists for ${dto.year}-${String(dto.month).padStart(2, '0')}`,
      );
    }

    const latestForPeriod = await this.prisma.payrollRun.findFirst({
      where: { year: dto.year, month: dto.month },
      orderBy: { revision: 'desc' },
      select: { revision: true, id: true },
    });
    const nextRevision = (latestForPeriod?.revision ?? 0) + 1;

    const periodStart = new Date(Date.UTC(dto.year, dto.month - 1, 1));
    const periodEnd = new Date(Date.UTC(dto.year, dto.month, 0));

    const run = await this.prisma.payrollRun.create({
      data: {
        month: dto.month,
        year: dto.year,
        revision: nextRevision,
        reversedFromRunId: latestForPeriod?.id ?? null,
        periodStart,
        periodEnd,
        status: PayrollRunStatus.DRAFT,
        processedById: actor.userId,
        notes: dto.notes,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_RUN_CREATED',
      entityType: 'PayrollRun',
      entityId: run.id,
      afterData: run,
    });

    if (this.notifications) {
      await this.notifications.notifyRoleUsers(['HR_ADMIN', 'FINANCE'], {
        category: 'PAYROLL',
        title: `Payroll run initialized (${dto.year}-${String(dto.month).padStart(2, '0')})`,
        message: `Draft payroll run Rev ${nextRevision} created by ${actor.email}.`,
        actionUrl: `/payroll/runs/${run.id}`,
        dedupeKey: `payroll-run-created:${run.id}`,
      });
    }

    return run;
  }

  async addAdjustment(runId: string, dto: AddPayrollAdjustmentDto, actor: AuthUserContext) {
    const run = await this.prisma.payrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.isLocked || run.status === PayrollRunStatus.FINALIZED || run.status === PayrollRunStatus.PAID) {
      throw new BadRequestException('Cannot add adjustments to a finalized or locked payroll run');
    }

    const adj = await this.prisma.payrollAdjustment.create({
      data: {
        payrollRunId: runId,
        employeeId: dto.employeeId,
        type: dto.type,
        label: dto.label.trim(),
        amount: new Prisma.Decimal(new Decimal(dto.amount).toFixed(2)),
        reason: dto.reason.trim(),
        createdByUserId: actor.userId,
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_ADJUSTMENT_ADDED',
      entityType: 'PayrollAdjustment',
      entityId: adj.id,
      afterData: adj,
    });

    return adj;
  }

  private async getEffectiveStatutoryRule<T>(code: string, asOf: Date): Promise<T | null> {
    const rule = await this.prisma.payrollStatutoryRule.findFirst({
      where: {
        code,
        isActive: true,
        effectiveFrom: { lte: asOf },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOf } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    });
    return rule ? (rule.ruleConfig as unknown as T) : null;
  }

  async calculatePreview(runId: string, actor: AuthUserContext) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: { adjustments: true },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (
      run.isLocked ||
      run.status === PayrollRunStatus.FINALIZED ||
      run.status === PayrollRunStatus.PAID ||
      run.status === PayrollRunStatus.REVERSED
    ) {
      throw new BadRequestException('Finalized, reversed, or locked payroll cannot be recalculated');
    }

    const [company, holidays] = await Promise.all([
      this.prisma.companySetting.findFirst({
        select: { payrollDivisorPolicy: true, workingDays: true, paidLeavePaidInPayroll: true },
      }),
      this.prisma.holiday.findMany({
        where: { isActive: true, date: { gte: run.periodStart, lte: run.periodEnd } },
      }),
    ]);

    const workingDayNums = Array.isArray(company?.workingDays)
      ? (company!.workingDays as number[])
      : [1, 2, 3, 4, 5];
    const holidaySet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));
    const divisorPolicy = company?.payrollDivisorPolicy ?? PayrollDivisorPolicy.CALENDAR_DAYS;

    const calendarPeriodDays = run.periodEnd.getUTCDate();
    const periodDays =
      divisorPolicy === PayrollDivisorPolicy.FIXED_30
        ? 30
        : divisorPolicy === PayrollDivisorPolicy.WORKING_DAYS
          ? Math.max(1, countWorkingDays(run.periodStart, run.periodEnd, workingDayNums, holidaySet))
          : calendarPeriodDays;

    const employees = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        joiningDate: { lte: run.periodEnd },
        OR: [
          { employmentStatus: { in: ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'] } },
          {
            employmentStatus: { in: ['RESIGNED', 'TERMINATED', 'INACTIVE'] },
            exitDate: { gte: run.periodStart },
          },
        ],
      },
      include: {
        salaryAssignments: {
          where: {
            effectiveFrom: { lte: run.periodEnd },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: run.periodStart } }],
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    });

    const epfRule = await this.getEffectiveStatutoryRule<EpfRuleConfig>('EPF', run.periodEnd);
    const esiRule = await this.getEffectiveStatutoryRule<EsiRuleConfig>('ESI', run.periodEnd);
    const tdsNewRule = await this.getEffectiveStatutoryRule<TdsRuleConfig>('TDS_NEW', run.periodEnd);
    const tdsOldRule = await this.getEffectiveStatutoryRule<TdsRuleConfig>('TDS_OLD', run.periodEnd);
    const ptKaRule = await this.getEffectiveStatutoryRule<PtRuleConfig>('PT_KA', run.periodEnd);
    const ptMhRule = await this.getEffectiveStatutoryRule<PtRuleConfig>('PT_MH', run.periodEnd);

    const componentMeta = await this.prisma.salaryComponent.findMany({
      orderBy: [{ priority: 'asc' }, { displayOrder: 'asc' }],
    });
    const nameByCode = new Map(componentMeta.map((c) => [c.code, c.name]));
    const priorityByCode = new Map(componentMeta.map((c) => [c.code, c.priority]));

    const fy = computeFinancialYear(run.year, run.month);
    const declarations = await this.prisma.taxDeclaration.findMany({
      where: { financialYear: fy },
    });
    const declarationByEmp = new Map(declarations.map((d) => [d.employeeId, d]));

    let sumGross = new Decimal(0);
    let sumDeductions = new Decimal(0);
    let sumNet = new Decimal(0);

    const computedItems: Array<{
      employeeId: string;
      salaryAssignmentId: string;
      workingDaysInPeriod: string;
      paidDays: string;
      unpaidLeaveDays: string;
      overtimeHours: string;
      prorationMeta: Record<string, unknown>;
      result: ReturnType<typeof calculateEmployeePayroll>;
    }> = [];

    for (const emp of employees) {
      const sal = emp.salaryAssignments[0];
      if (!sal) continue;
      if (emp.exitDate && emp.exitDate < run.periodStart) continue;

      const effStart = emp.joiningDate > run.periodStart ? emp.joiningDate : run.periodStart;
      const effEnd = emp.exitDate && emp.exitDate < run.periodEnd ? emp.exitDate : run.periodEnd;
      if (effEnd < effStart) continue;

      const fullPeriodCovered =
        effStart.getTime() === run.periodStart.getTime() &&
        effEnd.getTime() === run.periodEnd.getTime();
      const eligibleDays = fullPeriodCovered
        ? periodDays
        : divisorPolicy === PayrollDivisorPolicy.WORKING_DAYS
          ? countWorkingDays(effStart, effEnd, workingDayNums, holidaySet)
          : Math.min(periodDays, countCalendarOverlapDays(effStart, effEnd, run.periodStart, run.periodEnd));

      if (eligibleDays <= 0) continue;

      // Only APPROVED unpaid leaves (LWP) inside effective service window are deducted.
      // Approved paid leaves never deduct pay unless company disables paidLeavePaidInPayroll.
      const unpaidLeaves = await this.prisma.leaveRequest.findMany({
        where: {
          employeeId: emp.id,
          status: LeaveRequestStatus.APPROVED,
          leaveType:
            company?.paidLeavePaidInPayroll === false ? undefined : { isPaid: false },
          startDate: { lte: effEnd },
          endDate: { gte: effStart },
        },
      });

      const unpaidDays = unpaidLeaves.reduce((acc, l) => {
        if (l.startDate >= effStart && l.endDate <= effEnd) {
          return acc.plus(new Decimal(l.totalDays.toString()));
        }
        const ovStart = l.startDate > effStart ? l.startDate : effStart;
        const ovEnd = l.endDate < effEnd ? l.endDate : effEnd;
        const ovWorking = l.isHalfDay
          ? 0.5
          : countWorkingDays(ovStart, ovEnd, workingDayNums, holidaySet);
        return acc.plus(new Decimal(ovWorking));
      }, new Decimal(0));

      const paidDays = Decimal.max(new Decimal(0), new Decimal(eligibleDays).minus(unpaidDays));
      const approvedOtRecords = await this.prisma.overtimeRecord.findMany({
        where: {
          employeeId: emp.id,
          workDate: { gte: effStart, lte: effEnd },
          OR: [{ isPaid: false }, { paidPayrollRunId: runId }],
        },
      });
      const overtimeHours = approvedOtRecords.reduce(
        (acc, rec) => acc.plus(rec.effectivePayHours.toString()),
        new Decimal(0),
      );

      const snapshot = (sal.componentSnapshot || {}) as Record<string, string>;
      const baseComponents = Object.entries(snapshot)
        .sort(([a], [b]) => (priorityByCode.get(a) ?? 99) - (priorityByCode.get(b) ?? 99))
        .map(([code, amount]) => ({
          code,
          name: nameByCode.get(code) || code,
          monthlyAmount: amount,
          isProRata: true,
        }));

      const empAdjustments = run.adjustments
        .filter((a) => a.employeeId === emp.id)
        .map((a) => ({
          type: a.type,
          label: a.label,
          amount: a.amount.toString(),
        }));

      const ptRule = sal.ptState === 'MH' ? ptMhRule : ptKaRule;
      const empDecl = declarationByEmp.get(emp.id);
      const effectiveRegime = empDecl?.taxRegime || sal.taxRegime;
      const tdsRule = effectiveRegime === 'OLD' ? tdsOldRule : tdsNewRule;
      const taxExemptionsAnnual = empDecl
        ? new Decimal(empDecl.section80C.toString())
            .plus(empDecl.section80D.toString())
            .plus(empDecl.hraExemption.toString())
            .plus(empDecl.npsContribution.toString())
            .plus(empDecl.otherExemptions.toString())
            .toFixed(2)
        : undefined;

      const result = calculateEmployeePayroll({
        month: run.month,
        year: run.year,
        periodDays,
        paidDays: paidDays.toFixed(2),
        unpaidLeaveDays: unpaidDays.toFixed(2),
        overtimeHours: overtimeHours.toFixed(2),
        baseComponents,
        adjustments: empAdjustments,
        pfApplicable: sal.pfApplicable,
        esiApplicable: sal.esiApplicable,
        epfRule,
        esiRule,
        ptRule,
        tdsRule,
        taxExemptionsAnnual,
      });

      sumGross = sumGross.plus(result.grossEarnings);
      sumDeductions = sumDeductions.plus(result.totalDeductions);
      sumNet = sumNet.plus(result.netSalary);

      computedItems.push({
        employeeId: emp.id,
        salaryAssignmentId: sal.id,
        workingDaysInPeriod: new Decimal(periodDays).toFixed(2),
        paidDays: paidDays.toFixed(2),
        unpaidLeaveDays: unpaidDays.toFixed(2),
        overtimeHours: overtimeHours.toFixed(2),
        prorationMeta: {
          divisorPolicy,
          eligibleDays,
          effectiveStart: effStart.toISOString().slice(0, 10),
          effectiveEnd: effEnd.toISOString().slice(0, 10),
          proratedForJoinOrExit: !fullPeriodCovered,
        },
        result,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payrollItem.deleteMany({ where: { payrollRunId: runId } });

      for (const item of computedItems) {
        await tx.payrollItem.create({
          data: {
            payrollRunId: runId,
            employeeId: item.employeeId,
            salaryAssignmentId: item.salaryAssignmentId,
            workingDaysInPeriod: new Prisma.Decimal(item.workingDaysInPeriod),
            paidDays: new Prisma.Decimal(item.paidDays),
            unpaidLeaveDays: new Prisma.Decimal(item.unpaidLeaveDays),
            overtimeHours: new Prisma.Decimal(item.overtimeHours),
            grossEarnings: new Prisma.Decimal(item.result.grossEarnings),
            totalDeductions: new Prisma.Decimal(item.result.totalDeductions),
            netSalary: new Prisma.Decimal(item.result.netSalary),
            employerPf: new Prisma.Decimal(item.result.employerPf),
            employerEsi: new Prisma.Decimal(item.result.employerEsi),
            calculationMeta: {
              lwpDeduction: item.result.lwpDeduction,
              overtimePay: item.result.overtimePay,
              ...item.prorationMeta,
            },
            breakdowns: {
              create: item.result.breakdowns.map((b) => ({
                componentCode: b.componentCode,
                componentName: b.componentName,
                type: b.type,
                amount: new Prisma.Decimal(b.amount),
                formulaNote: b.formulaNote,
              })),
            },
          },
        });
      }

      await tx.payrollRun.update({
        where: { id: runId },
        data: {
          status: PayrollRunStatus.PREVIEWED,
          totalEmployees: computedItems.length,
          totalGross: new Prisma.Decimal(sumGross.toFixed(2)),
          totalDeductions: new Prisma.Decimal(sumDeductions.toFixed(2)),
          totalNetPay: new Prisma.Decimal(sumNet.toFixed(2)),
          processedById: actor.userId,
        },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_CALCULATED',
      entityType: 'PayrollRun',
      entityId: runId,
      afterData: {
        totalEmployees: computedItems.length,
        totalGross: sumGross.toFixed(2),
        totalDeductions: sumDeductions.toFixed(2),
        totalNetPay: sumNet.toFixed(2),
      },
    });

    return this.getRunDetails(runId);
  }

  async approveRun(runId: string, actor: AuthUserContext) {
    const run = await this.prisma.payrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.status !== PayrollRunStatus.PREVIEWED) {
      throw new BadRequestException('Only PREVIEWED payroll runs can be approved');
    }

    const updated = await this.prisma.payrollRun.update({
      where: { id: runId },
      data: {
        status: PayrollRunStatus.APPROVED,
        approvedById: actor.userId,
        approvedAt: new Date(),
      },
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_APPROVED',
      entityType: 'PayrollRun',
      entityId: runId,
      beforeData: { status: run.status },
      afterData: { status: updated.status },
    });

    if (this.notifications) {
      await this.notifications.notifyRoleUsers(['HR_ADMIN', 'FINANCE'], {
        category: 'PAYROLL',
        title: `Payroll run approved (${run.year}-${String(run.month).padStart(2, '0')})`,
        message: `Payroll run is approved and ready for finalization.`,
        actionUrl: `/payroll/runs/${runId}`,
        dedupeKey: `payroll-approved:${runId}`,
      });
    }

    return updated;
  }

  private assertRunReconciliation(run: {
    totalGross: Prisma.Decimal;
    totalDeductions: Prisma.Decimal;
    totalNetPay: Prisma.Decimal;
    items: Array<{
      employee: { employeeCode: string };
      grossEarnings: Prisma.Decimal;
      totalDeductions: Prisma.Decimal;
      netSalary: Prisma.Decimal;
      breakdowns: Array<{ type: SalaryComponentType; amount: Prisma.Decimal }>;
    }>;
  }): void {
    if (run.items.length === 0) {
      throw new BadRequestException('Cannot finalize an empty payroll run with zero calculated employees');
    }

    let sumGross = new Decimal(0);
    let sumDeductions = new Decimal(0);
    let sumNet = new Decimal(0);

    for (const item of run.items) {
      const gross = new Decimal(item.grossEarnings.toString());
      const ded = new Decimal(item.totalDeductions.toString());
      const net = new Decimal(item.netSalary.toString());

      if (gross.isNegative() || ded.isNegative() || net.isNegative()) {
        throw new BadRequestException(
          `Negative payroll total detected for employee ${item.employee.employeeCode}`,
        );
      }

      const lineEarnings = item.breakdowns
        .filter((b) => b.type === SalaryComponentType.EARNING)
        .reduce((acc, b) => acc.plus(b.amount.toString()), new Decimal(0));
      const lineDeductions = item.breakdowns
        .filter((b) => b.type === SalaryComponentType.DEDUCTION)
        .reduce((acc, b) => acc.plus(b.amount.toString()), new Decimal(0));

      if (lineEarnings.minus(gross).abs().greaterThan('0.05')) {
        throw new BadRequestException(
          `Reconciliation failed for ${item.employee.employeeCode}: earnings breakdown (${lineEarnings.toFixed(2)}) != gross (${gross.toFixed(2)})`,
        );
      }
      if (lineDeductions.minus(ded).abs().greaterThan('0.05')) {
        throw new BadRequestException(
          `Reconciliation failed for ${item.employee.employeeCode}: deductions breakdown (${lineDeductions.toFixed(2)}) != deductions (${ded.toFixed(2)})`,
        );
      }
      const expectedNet = Decimal.max(new Decimal(0), gross.minus(ded));
      if (expectedNet.minus(net).abs().greaterThan('0.05')) {
        throw new BadRequestException(
          `Reconciliation failed for ${item.employee.employeeCode}: gross - deductions != net salary`,
        );
      }

      sumGross = sumGross.plus(gross);
      sumDeductions = sumDeductions.plus(ded);
      sumNet = sumNet.plus(net);
    }

    if (
      sumGross.minus(run.totalGross.toString()).abs().greaterThan('0.05') ||
      sumDeductions.minus(run.totalDeductions.toString()).abs().greaterThan('0.05') ||
      sumNet.minus(run.totalNetPay.toString()).abs().greaterThan('0.05')
    ) {
      throw new BadRequestException('Payroll run summary totals do not reconcile with employee items');
    }
  }

  async finalizeRun(runId: string, actor: AuthUserContext) {
    const company = await this.prisma.companySetting.findFirst();
    if (!actor.roles.includes('HR_ADMIN') && !company?.financeCanFinalizePayroll) {
      throw new ForbiddenException(
        'Payroll finalization requires HR Admin approval under current company policy',
      );
    }

    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: {
        items: {
          include: {
            employee: {
              include: { department: true, designation: true },
            },
            breakdowns: true,
          },
        },
      },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (
      run.isLocked ||
      run.status === PayrollRunStatus.FINALIZED ||
      run.status === PayrollRunStatus.PAID ||
      run.status === PayrollRunStatus.REVERSED
    ) {
      throw new BadRequestException('Payroll run is already finalized, reversed, or locked');
    }
    if (run.status !== PayrollRunStatus.APPROVED) {
      throw new BadRequestException('Payroll run must be APPROVED before finalization');
    }

    this.assertRunReconciliation(run);

    const companyAddress = [
      company?.addressLine1,
      company?.city,
      company?.state,
      company?.postalCode,
    ]
      .filter(Boolean)
      .join(', ');

    const finalized = await this.prisma.$transaction(async (tx) => {
      const updatedRun = await tx.payrollRun.update({
        where: { id: runId },
        data: {
          status: PayrollRunStatus.FINALIZED,
          isLocked: true,
          finalizedById: actor.userId,
          finalizedAt: new Date(),
        },
      });

      const ym = `${run.year}${String(run.month).padStart(2, '0')}`;
      const revSuffix = run.revision > 1 ? `-R${run.revision}` : '';
      for (const item of run.items) {
        const payslipNo = `PS-${ym}${revSuffix}-${item.employee.employeeCode}`;
        await tx.payslip.upsert({
          where: { payrollItemId: item.id },
          update: {},
          create: {
            payrollRunId: runId,
            payrollItemId: item.id,
            employeeId: item.employeeId,
            payslipNumber: payslipNo,
            month: run.month,
            year: run.year,
            revision: run.revision,
            isReversed: false,
            grossEarnings: item.grossEarnings,
            totalDeductions: item.totalDeductions,
            netSalary: item.netSalary,
            snapshotData: {
              companyName: company?.companyName || 'WorkforceOS India Pvt. Ltd.',
              companyLegalName: company?.legalName || null,
              companyAddress,
              companyEmail: company?.email || null,
              companyPhone: company?.phone || null,
              employeeCode: item.employee.employeeCode,
              employeeName: `${item.employee.firstName} ${item.employee.lastName}`,
              department: item.employee.department.name,
              designation: item.employee.designation.title,
              joiningDate: item.employee.joiningDate.toISOString(),
              bankName: item.employee.bankName,
              maskedBankAccount: maskBankAccount(item.employee.bankAccountNumber),
              panNumber: item.employee.panNumber,
              uanNumber: item.employee.uanNumber,
              workingDays: item.workingDaysInPeriod.toString(),
              paidDays: item.paidDays.toString(),
              unpaidDays: item.unpaidLeaveDays.toString(),
              breakdowns: item.breakdowns.map((b) => ({
                componentCode: b.componentCode,
                componentName: b.componentName,
                type: b.type,
                amount: b.amount.toString(),
                formulaNote: b.formulaNote,
              })),
            },
          },
        });

        if (new Decimal(item.overtimeHours.toString()).gt(0)) {
          await tx.overtimeRecord.updateMany({
            where: {
              employeeId: item.employeeId,
              workDate: { gte: run.periodStart, lte: run.periodEnd },
              createdAt: { lte: item.updatedAt },
              isPaid: false,
            },
            data: {
              isPaid: true,
              paidPayrollRunId: runId,
              payrollItemId: item.id,
              paidAt: new Date(),
            },
          });
        }
      }

      return updatedRun;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_FINALIZED',
      entityType: 'PayrollRun',
      entityId: runId,
      beforeData: { status: run.status, isLocked: false },
      afterData: { status: finalized.status, isLocked: true, payslipsGenerated: run.items.length },
    });

    if (this.notifications) {
      for (const item of run.items) {
        if (item.employee.userId) {
          await this.notifications.notify({
            userId: item.employee.userId,
            category: 'PAYROLL',
            title: `Payslip published for ${run.year}-${String(run.month).padStart(2, '0')}`,
            message: `Your payslip for ${run.year}-${String(run.month).padStart(2, '0')} is now available (Net INR ${item.netSalary.toString()}).`,
            actionUrl: '/my-payslips',
            dedupeKey: `payslip-published:${runId}:${item.employeeId}`,
            email: true,
          });
        }
      }
      await this.notifications.notifyRoleUsers(['HR_ADMIN', 'FINANCE'], {
        category: 'PAYROLL',
        title: `Payroll finalized (${run.year}-${String(run.month).padStart(2, '0')})`,
        message: `${run.items.length} payslips generated and run locked cleanly.`,
        actionUrl: `/payroll/runs/${runId}`,
        dedupeKey: `payroll-finalized:${runId}`,
      });
    }

    return finalized;
  }

  async markPaid(runId: string, dto: MarkPayrollPaidDto, actor: AuthUserContext) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: { items: { include: { employee: { select: { userId: true } } } } },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.status !== PayrollRunStatus.FINALIZED) {
      throw new BadRequestException('Only FINALIZED payroll runs can be marked PAID');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.payrollItem.updateMany({
        where: { payrollRunId: runId },
        data: {
          paymentStatus: PaymentStatus.PAID,
          paymentReference: dto.paymentReference,
          paidAt: now,
        },
      });
      return tx.payrollRun.update({
        where: { id: runId },
        data: { status: PayrollRunStatus.PAID },
      });
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_MARKED_PAID',
      entityType: 'PayrollRun',
      entityId: runId,
      afterData: { status: updated.status, paymentReference: dto.paymentReference },
    });

    if (this.notifications) {
      for (const item of run.items) {
        if (item.employee.userId) {
          await this.notifications.notify({
            userId: item.employee.userId,
            category: 'PAYROLL',
            title: `Salary disbursed for ${run.year}-${String(run.month).padStart(2, '0')}`,
            message: `Salary payment batch (${dto.paymentReference}) has been released.`,
            actionUrl: '/my-payslips',
            dedupeKey: `payroll-paid:${runId}:${item.employeeId}`,
          });
        }
      }
    }

    return updated;
  }

  async reverseRun(runId: string, dto: ReversePayrollRunDto, actor: AuthUserContext) {
    const company = await this.prisma.companySetting.findFirst();
    if (!actor.roles.includes('HR_ADMIN') && !company?.financeCanFinalizePayroll) {
      throw new ForbiddenException(
        'Payroll reversal requires HR Admin authorization under current company policy',
      );
    }

    const reason = dto.reason?.trim();
    if (!reason || reason.length < 5) {
      throw new BadRequestException('A clear reversal reason (minimum 5 characters) is required');
    }

    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: {
        items: { include: { employee: { select: { userId: true } } } },
        payslips: true,
      },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (
      run.status !== PayrollRunStatus.FINALIZED &&
      run.status !== PayrollRunStatus.PAID
    ) {
      throw new BadRequestException(
        `Only FINALIZED or PAID payroll runs can be reversed (current status: ${run.status})`,
      );
    }

    const now = new Date();
    const reversed = await this.prisma.$transaction(async (tx) => {
      const revRun = await tx.payrollRun.update({
        where: { id: runId },
        data: {
          status: PayrollRunStatus.REVERSED,
          isLocked: true,
          reversedById: actor.userId,
          reversedAt: now,
          reversalReason: reason,
        },
      });

      await tx.overtimeRecord.updateMany({
        where: { paidPayrollRunId: runId },
        data: {
          isPaid: false,
          paidPayrollRunId: null,
          payrollItemId: null,
          paidAt: null,
        },
      });

      for (const slip of run.payslips) {
        const snap = (slip.snapshotData || {}) as Record<string, unknown>;
        await tx.payslip.update({
          where: { id: slip.id },
          data: {
            isReversed: true,
            snapshotData: {
              ...snap,
              reversed: true,
              reversalReason: reason,
              reversedAt: now.toISOString(),
            },
          },
        });
      }

      return revRun;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'PAYROLL_REVERSED',
      entityType: 'PayrollRun',
      entityId: runId,
      beforeData: { status: run.status },
      afterData: { status: PayrollRunStatus.REVERSED, reversalReason: reason, reversedAt: now.toISOString() },
    });

    if (this.notifications) {
      await this.notifications.notifyRoleUsers(['HR_ADMIN', 'FINANCE'], {
        category: 'PAYROLL',
        title: `Payroll run reversed (${run.year}-${String(run.month).padStart(2, '0')} Rev ${run.revision})`,
        message: `Payroll run reversed by ${actor.email}. Reason: ${reason}. A replacement run may now be created.`,
        actionUrl: `/payroll`,
        dedupeKey: `payroll-reversed:${runId}`,
        email: true,
      });
    }

    return reversed;
  }

  async listPayslips(employeeId: string | undefined, actor: AuthUserContext) {
    const scope = hasPermission(actor, 'payroll', PermissionAction.READ);
    if (!scope) throw new ForbiddenException('Not authorized to view payslips');

    const targetEmployeeId =
      scope === PermissionScope.ALL ? employeeId : actor.employeeId ?? '__none__';

    if (scope !== PermissionScope.ALL && employeeId && employeeId !== actor.employeeId) {
      throw new ForbiddenException('Employees can only access their own payslips');
    }

    return this.prisma.payslip.findMany({
      where: targetEmployeeId ? { employeeId: targetEmployeeId } : {},
      include: {
        employee: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        },
        payrollRun: { select: { status: true } },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { revision: 'desc' }],
    });
  }

  async getPayslipPdf(payslipId: string, actor: AuthUserContext): Promise<{ buffer: Buffer; fileName: string }> {
    const payslip = await this.prisma.payslip.findUnique({
      where: { id: payslipId },
      include: {
        employee: { include: { department: true, designation: true } },
      },
    });
    if (!payslip) throw new NotFoundException('Payslip not found');

    const scope = hasPermission(actor, 'payroll', PermissionAction.READ);
    if (scope !== PermissionScope.ALL && payslip.employeeId !== actor.employeeId) {
      throw new ForbiddenException('You are not authorized to download this payslip');
    }

    const company = await this.prisma.companySetting.findFirst();
    const snap = (payslip.snapshotData || {}) as Record<string, any>;
    const breakdowns = (snap.breakdowns || []) as Array<{
      componentName: string;
      type: string;
      amount: string;
    }>;

    const companyAddress =
      snap.companyAddress ||
      [company?.addressLine1, company?.city, company?.state, company?.postalCode].filter(Boolean).join(', ');

    const buffer = await this.pdfService.generatePayslipPdf({
      companyName: snap.companyName || company?.companyName || 'WorkforceOS India Pvt. Ltd.',
      companyLegalName: snap.companyLegalName ?? company?.legalName ?? null,
      companyAddress: companyAddress || 'Bengaluru, Karnataka',
      companyEmail: snap.companyEmail ?? company?.email ?? null,
      companyPhone: snap.companyPhone ?? company?.phone ?? null,
      payslipNumber: payslip.payslipNumber,
      month: payslip.month,
      year: payslip.year,
      revision: payslip.revision,
      isReversed: payslip.isReversed,
      employeeCode: snap.employeeCode || payslip.employee.employeeCode,
      employeeName: snap.employeeName || `${payslip.employee.firstName} ${payslip.employee.lastName}`,
      department: snap.department || payslip.employee.department.name,
      designation: snap.designation || payslip.employee.designation.title,
      joiningDate: snap.joiningDate ?? payslip.employee.joiningDate,
      bankName: snap.bankName ?? payslip.employee.bankName,
      bankAccountNumber: snap.maskedBankAccount ?? payslip.employee.bankAccountNumber,
      panNumber: snap.panNumber ?? payslip.employee.panNumber,
      uanNumber: snap.uanNumber ?? payslip.employee.uanNumber,
      paidDays: snap.paidDays || '30',
      workingDays: snap.workingDays || '30',
      unpaidDays: snap.unpaidDays ?? undefined,
      grossEarnings: payslip.grossEarnings.toString(),
      totalDeductions: payslip.totalDeductions.toString(),
      netSalary: payslip.netSalary.toString(),
      generatedAt: payslip.generatedAt,
      breakdowns,
    });

    return { buffer, fileName: `${payslip.payslipNumber}.pdf` };
  }
}
