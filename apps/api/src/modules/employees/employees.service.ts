import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContactType,
  EmploymentStatus,
  EmploymentType,
  PermissionAction,
  PermissionScope,
  Prisma,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { PrismaService } from '../../common/prisma/prisma.service';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { FOUR_ROLE_CODES } from '@workforceos/shared';
import {
  AuthUserContext,
  HierarchyScopeService,
  hasPermission,
  isFinanceUser,
  isHrAdmin,
} from '../../common/security/rbac';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { NotificationsService } from '../notifications/notifications.service';
import { OrganizationService } from '../organization/organization.module';
import { CreateEmployeeDto, DeactivateEmployeeDto, EmployeeQueryDto, UpdateEmployeeDto } from './employees.dto';

function maskAccountNumber(acc?: string | null): string | null {
  if (!acc) return null;
  if (acc.length <= 4) return '****';
  return `${'*'.repeat(acc.length - 4)}${acc.slice(-4)}`;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: HierarchyScopeService,
    private readonly orgService: OrganizationService,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async generateNextEmployeeCode(tx: Prisma.TransactionClient | PrismaService = this.prisma): Promise<string> {
    const employees = await tx.employee.findMany({ select: { employeeCode: true } });
    let maxNum = 0;
    for (const emp of employees) {
      const match = /^WOS-(\d+)$/i.exec(emp.employeeCode);
      if (match) {
        const val = Number(match[1]);
        if (val > maxNum) maxNum = val;
      }
    }
    return `WOS-${String(maxNum + 1).padStart(4, '0')}`;
  }

  async getNextEmployeeCode() {
    return { employeeCode: await this.generateNextEmployeeCode() };
  }

  private canViewFinancial(actor: AuthUserContext, targetEmployeeId: string): boolean {
    if (actor.employeeId === targetEmployeeId) return true;
    if (isHrAdmin(actor) || isFinanceUser(actor)) return true;
    const finScope = hasPermission(actor, 'employee_financial', PermissionAction.READ);
    return finScope === PermissionScope.ALL;
  }

  private canViewPersonalDetails(actor: AuthUserContext, targetEmployeeId: string): boolean {
    if (actor.employeeId === targetEmployeeId) return true;
    return isHrAdmin(actor);
  }

  private sanitizeEmployeeRecord<T extends Record<string, any>>(emp: T, actor: AuthUserContext): T {
    const canFin = this.canViewFinancial(actor, emp.id);
    const canPersonal = this.canViewPersonalDetails(actor, emp.id);

    const copy: Record<string, any> = { ...emp };
    if (!canFin) {
      delete copy.bankName;
      delete copy.bankAccountHolder;
      delete copy.bankAccountNumber;
      delete copy.ifscCode;
      delete copy.panNumber;
      delete copy.uanNumber;
      delete copy.esiNumber;
      delete copy.salaryAssignments;
    } else if (
      copy.bankAccountNumber &&
      actor.employeeId !== emp.id &&
      !isFinanceUser(actor) &&
      !isHrAdmin(actor)
    ) {
      copy.bankAccountNumber = maskAccountNumber(copy.bankAccountNumber);
    }

    if (!canPersonal) {
      delete copy.user;
      delete copy.personalEmail;
      delete copy.dateOfBirth;
      delete copy.avatarStorageKey;
      if (Array.isArray(copy.contacts)) {
        copy.contacts = [];
      }
      if (isFinanceUser(actor) && actor.employeeId !== emp.id) {
        delete copy.employmentHistory;
        delete copy.directReports;
      }
    }

    return copy as T;
  }

  private async assertEmployeeVisible(employeeId: string, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'employees',
      PermissionAction.READ,
    );
    if (visibleIds !== null && !visibleIds.includes(employeeId)) {
      throw new ForbiddenException('You are not authorized to access this employee record');
    }
  }

  async findAll(query: EmployeeQueryDto, actor: AuthUserContext) {
    const visibleIds = await this.scopeService.resolveVisibleEmployeeIds(
      actor,
      'employees',
      PermissionAction.READ,
    );

    const where: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      ...(visibleIds !== null ? { id: { in: visibleIds } } : {}),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.designationId ? { designationId: query.designationId } : {}),
      ...(query.employmentStatus ? { employmentStatus: query.employmentStatus } : {}),
      ...(query.employmentType ? { employmentType: query.employmentType } : {}),
      ...(query.workLocation
        ? { workLocation: { contains: query.workLocation, mode: 'insensitive' } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { workEmail: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const allowedSort = new Set(['employeeCode', 'firstName', 'joiningDate', 'createdAt', 'employmentStatus']);
    const sortBy = query.sortBy && allowedSort.has(query.sortBy) ? query.sortBy : 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        include: {
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true, grade: true } },
          team: { select: { id: true, code: true, name: true } },
          reportingManager: {
            select: { id: true, employeeCode: true, firstName: true, lastName: true },
          },
        },
        orderBy: { [sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.sanitizeEmployeeRecord(row, actor)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async findOne(id: string, actor: AuthUserContext) {
    await this.assertEmployeeVisible(id, actor);

    const emp = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            lastLoginAt: true,
            userRole: { select: { role: { select: { code: true, name: true } } } },
          },
        },
        department: true,
        designation: true,
        team: true,
        reportingManager: {
          select: { id: true, employeeCode: true, firstName: true, lastName: true, workEmail: true },
        },
        directReports: {
          where: { deletedAt: null },
          select: { id: true, employeeCode: true, firstName: true, lastName: true, designation: { select: { title: true } } },
        },
        contacts: true,
        employmentHistory: { orderBy: { effectiveDate: 'desc' } },
        salaryAssignments: {
          include: { salaryStructure: { select: { id: true, code: true, name: true } } },
          orderBy: { effectiveFrom: 'desc' },
        },
      },
    });

    if (!emp) throw new NotFoundException('Employee not found');
    return this.sanitizeEmployeeRecord(emp, actor);
  }

  async getTabData(id: string, tab: string, actor: AuthUserContext) {
    await this.assertEmployeeVisible(id, actor);
    const emp = await this.findOne(id, actor);

    switch (tab) {
      case 'overview':
      case 'personal':
      case 'employment':
        return emp;
      case 'attendance': {
        if (!hasPermission(actor, 'attendance', PermissionAction.READ)) {
          throw new ForbiddenException('Not authorized to view attendance tab');
        }
        const records = await this.prisma.attendanceRecord.findMany({
          where: { employeeId: id },
          include: { shift: { select: { name: true, code: true } } },
          orderBy: { attendanceDate: 'desc' },
          take: 60,
        });
        return { employeeId: id, records };
      }
      case 'leave': {
        if (!hasPermission(actor, 'leave', PermissionAction.READ)) {
          throw new ForbiddenException('Not authorized to view leave tab');
        }
        const year = new Date().getFullYear();
        const [balances, requests] = await Promise.all([
          this.prisma.leaveBalance.findMany({
            where: { employeeId: id, year },
            include: { leaveType: true },
          }),
          this.prisma.leaveRequest.findMany({
            where: { employeeId: id },
            include: { leaveType: true, approvals: true },
            orderBy: { createdAt: 'desc' },
            take: 30,
          }),
        ]);
        return { employeeId: id, balances, requests };
      }
      case 'payroll': {
        if (!this.canViewFinancial(actor, id)) {
          throw new ForbiddenException('You are not authorized to view salary or payslip records for this employee');
        }
        const [salaryAssignments, payslips] = await Promise.all([
          this.prisma.employeeSalaryAssignment.findMany({
            where: { employeeId: id },
            include: { salaryStructure: true },
            orderBy: { effectiveFrom: 'desc' },
          }),
          this.prisma.payslip.findMany({
            where: { employeeId: id },
            orderBy: [{ year: 'desc' }, { month: 'desc' }],
            take: 24,
          }),
        ]);
        return { employeeId: id, salaryAssignments, payslips };
      }
      case 'documents': {
        if (!hasPermission(actor, 'documents', PermissionAction.READ)) {
          throw new ForbiddenException('Not authorized to view employee documents');
        }
        const docs = await this.prisma.employeeDocument.findMany({
          where: {
            employeeId: id,
            deletedAt: null,
            ...(!isHrAdmin(actor) && actor.employeeId !== id ? { isConfidential: false } : {}),
            ...(isFinanceUser(actor) && actor.employeeId !== id
              ? {
                  isConfidential: false,
                  category: { in: ['CONTRACT', 'OFFER_LETTER', 'APPOINTMENT_LETTER', 'POLICY', 'OTHER'] },
                }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
        });
        return { employeeId: id, documents: docs };
      }
      case 'assets': {
        if (!hasPermission(actor, 'assets', PermissionAction.READ)) {
          throw new ForbiddenException('Not authorized to view asset allocations');
        }
        const allocations = await this.prisma.assetAllocation.findMany({
          where: { employeeId: id },
          include: { asset: { include: { category: true } } },
          orderBy: { allocatedAt: 'desc' },
        });
        return { employeeId: id, allocations };
      }
      case 'performance': {
        if (!hasPermission(actor, 'performance', PermissionAction.READ)) {
          throw new ForbiddenException('Not authorized to view performance records');
        }
        const [goals, reviews] = await Promise.all([
          this.prisma.performanceGoal.findMany({
            where: { employeeId: id },
            include: { cycle: true },
            orderBy: { createdAt: 'desc' },
          }),
          this.prisma.performanceReview.findMany({
            where: { employeeId: id },
            include: {
              cycle: true,
              reviewer: { select: { id: true, firstName: true, lastName: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
        ]);
        const hideConfidential = !isHrAdmin(actor);
        return {
          employeeId: id,
          goals,
          reviews: reviews.map((r) => ({
            ...r,
            confidentialNotes:
              hideConfidential && r.reviewerId !== actor.employeeId ? undefined : r.confidentialNotes,
          })),
        };
      }
      case 'activity': {
        if (!isHrAdmin(actor)) {
          throw new ForbiddenException('Activity audit logs are restricted to HR Admin');
        }
        const logs = await this.prisma.auditLog.findMany({
          where: { entityType: 'Employee', entityId: id },
          orderBy: { createdAt: 'desc' },
          take: 50,
        });
        return { employeeId: id, logs };
      }
      default:
        throw new BadRequestException(`Unknown employee profile tab: ${tab}`);
    }
  }

  async create(dto: CreateEmployeeDto, actor: AuthUserContext) {
    if (dto.reportingManagerId) {
      const mgr = await this.prisma.employee.findFirst({
        where: { id: dto.reportingManagerId, deletedAt: null },
      });
      if (!mgr) throw new NotFoundException('Reporting manager not found');
    }

    const email = dto.workEmail.trim().toLowerCase();
    const initialPass = dto.initialPassword || 'Workforce@123';
    const passwordHash = await bcrypt.hash(initialPass, 10);

    const existingEmail = await this.prisma.employee.findUnique({ where: { workEmail: email } });
    if (existingEmail) {
      throw new ConflictException(`Work email ${email} is already registered to another employee`);
    }
    if (dto.createUserAccount !== false) {
      const existingUser = await this.prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        throw new ConflictException(`Login email ${email} already exists`);
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const resolvedCode = dto.employeeCode?.trim()
        ? dto.employeeCode.trim().toUpperCase()
        : await this.generateNextEmployeeCode(tx);

      const codeTaken = await tx.employee.findUnique({ where: { employeeCode: resolvedCode } });
      if (codeTaken) {
        throw new ConflictException(`Employee code ${resolvedCode} is already in use`);
      }

      let userId: string | null = null;
      if (dto.createUserAccount !== false) {
        const requestedCode = dto.roleCode || 'EMPLOYEE';
        if (!(FOUR_ROLE_CODES as readonly string[]).includes(requestedCode)) {
          throw new BadRequestException(`Invalid role code "${requestedCode}". Allowed: ${FOUR_ROLE_CODES.join(', ')}`);
        }
        const role = await tx.role.findUnique({ where: { code: requestedCode } });
        if (!role) throw new BadRequestException(`Role ${requestedCode} not found`);

        const user = await tx.user.create({
          data: {
            email,
            passwordHash,
            status: UserStatus.ACTIVE,
            mustChangePassword: true,
            userRole: { create: { roleId: role.id } },
            notificationPref: { create: {} },
          },
        });
        userId = user.id;
      }

      const employee = await tx.employee.create({
        data: {
          employeeCode: resolvedCode,
          userId,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          gender: dto.gender ?? null,
          personalEmail: dto.personalEmail?.trim().toLowerCase() ?? null,
          workEmail: email,
          phone: dto.phone.trim(),
          joiningDate: new Date(dto.joiningDate),
          employmentType: dto.employmentType ?? EmploymentType.FULL_TIME,
          employmentStatus: dto.employmentStatus ?? EmploymentStatus.ACTIVE,
          departmentId: dto.departmentId,
          designationId: dto.designationId,
          teamId: dto.teamId ?? null,
          reportingManagerId: dto.reportingManagerId ?? null,
          workLocation: dto.workLocation.trim(),
          probationPeriodDays: dto.probationPeriodDays ?? 90,
          confirmationDate: dto.confirmationDate ? new Date(dto.confirmationDate) : null,
          bankName: dto.bankName ?? null,
          bankAccountHolder: dto.bankAccountHolder ?? null,
          bankAccountNumber: dto.bankAccountNumber ?? null,
          ifscCode: dto.ifscCode?.toUpperCase() ?? null,
          panNumber: dto.panNumber?.toUpperCase() ?? null,
        },
        include: {
          department: true,
          designation: true,
        },
      });

      if (dto.currentAddress) {
        await tx.employeeContact.create({
          data: {
            employeeId: employee.id,
            contactType: ContactType.CURRENT_ADDRESS,
            addressLine1: dto.currentAddress,
          },
        });
      }
      if (dto.permanentAddress) {
        await tx.employeeContact.create({
          data: {
            employeeId: employee.id,
            contactType: ContactType.PERMANENT_ADDRESS,
            addressLine1: dto.permanentAddress,
          },
        });
      }
      if (dto.emergencyContactName || dto.emergencyContactPhone) {
        await tx.employeeContact.create({
          data: {
            employeeId: employee.id,
            contactType: ContactType.EMERGENCY,
            name: dto.emergencyContactName ?? null,
            relationship: dto.emergencyContactRelation ?? null,
            phone: dto.emergencyContactPhone ?? null,
          },
        });
      }

      await tx.employmentHistory.create({
        data: {
          employeeId: employee.id,
          effectiveDate: new Date(dto.joiningDate),
          changeType: 'JOINED',
          departmentId: dto.departmentId,
          designationId: dto.designationId,
          managerId: dto.reportingManagerId ?? null,
          workLocation: dto.workLocation,
          status: employee.employmentStatus,
          remarks: 'Initial employment record',
          changedById: actor.userId,
        },
      });

      // Initialize current year leave balances from active policies
      const year = new Date().getFullYear();
      const policies = await tx.leavePolicy.findMany({
        where: { isActive: true },
        include: { leaveType: true },
      });
      for (const policy of policies) {
        if (policy.applicableGender && employee.gender && policy.applicableGender !== employee.gender) {
          continue;
        }
        await tx.leaveBalance.create({
          data: {
            employeeId: employee.id,
            leaveTypeId: policy.leaveTypeId,
            year,
            allocatedDays: policy.annualEntitlement,
            accruedDays: policy.annualEntitlement,
            availableDays: policy.annualEntitlement,
          },
        });
      }

      // Assign default shift if exists
      const defaultShift = await tx.shift.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
      if (defaultShift) {
        await tx.employeeShiftAssignment.create({
          data: {
            employeeId: employee.id,
            shiftId: defaultShift.id,
            effectiveFrom: new Date(dto.joiningDate),
          },
        });
      }

      return employee;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: created.id,
      afterData: created,
    });

    if (created.userId) {
      await this.notifications.notify({
        userId: created.userId,
        category: 'ONBOARDING',
        title: `Welcome to WorkforceOS (${created.employeeCode})`,
        message: `Your employee profile in ${created.department.name} (${created.designation.title}) has been created.`,
        actionUrl: `/dashboard`,
        dedupeKey: `employee-welcome:${created.id}`,
      });
    }

    if (created.reportingManagerId) {
      const mgr = await this.prisma.employee.findUnique({
        where: { id: created.reportingManagerId },
        select: { userId: true },
      });
      if (mgr?.userId) {
        await this.notifications.notify({
          userId: mgr.userId,
          category: 'ONBOARDING',
          title: `New team member assigned: ${created.firstName} ${created.lastName}`,
          message: `${created.firstName} ${created.lastName} (${created.employeeCode}) joined ${created.department.name}.`,
          actionUrl: `/employees/${created.id}`,
          dedupeKey: `employee-mgr:${created.id}`,
        });
      }
    }

    return created;
  }

  async update(id: string, dto: UpdateEmployeeDto, actor: AuthUserContext) {
    const existing = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Employee not found');

    const updateScope = hasPermission(actor, 'employees', PermissionAction.UPDATE);
    if (!updateScope) throw new ForbiddenException('Missing permission to update employee');
    if (updateScope === PermissionScope.SELF && actor.employeeId !== id) {
      throw new ForbiddenException('You can only update your own contact details');
    }

    // Employees updating self cannot alter employment/dept/designation/status/salary
    const isSelfOnly = updateScope === PermissionScope.SELF;
    if (
      isSelfOnly &&
      (dto.departmentId || dto.designationId || dto.employmentStatus || dto.employmentType || dto.reportingManagerId !== undefined)
    ) {
      throw new ForbiddenException('Employees cannot modify employment status, department, or manager');
    }

    if (dto.reportingManagerId !== undefined) {
      await this.orgService.validateNoReportingCycle(id, dto.reportingManagerId);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: {
          ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
          ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
          ...(dto.dateOfBirth !== undefined ? { dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null } : {}),
          ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
          ...(dto.personalEmail !== undefined ? { personalEmail: dto.personalEmail } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
          ...(dto.employmentStatus !== undefined ? { employmentStatus: dto.employmentStatus } : {}),
          ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
          ...(dto.designationId !== undefined ? { designationId: dto.designationId } : {}),
          ...(dto.teamId !== undefined ? { teamId: dto.teamId } : {}),
          ...(dto.reportingManagerId !== undefined ? { reportingManagerId: dto.reportingManagerId } : {}),
          ...(dto.workLocation !== undefined ? { workLocation: dto.workLocation } : {}),
          ...(dto.confirmationDate !== undefined
            ? { confirmationDate: dto.confirmationDate ? new Date(dto.confirmationDate) : null }
            : {}),
          ...(dto.bankName !== undefined ? { bankName: dto.bankName } : {}),
          ...(dto.bankAccountHolder !== undefined ? { bankAccountHolder: dto.bankAccountHolder } : {}),
          ...(dto.bankAccountNumber !== undefined ? { bankAccountNumber: dto.bankAccountNumber } : {}),
          ...(dto.ifscCode !== undefined ? { ifscCode: dto.ifscCode?.toUpperCase() } : {}),
          ...(dto.panNumber !== undefined ? { panNumber: dto.panNumber?.toUpperCase() } : {}),
        },
        include: { department: true, designation: true, team: true },
      });

      if (dto.currentAddress !== undefined) {
        await tx.employeeContact.upsert({
          where: { employeeId_contactType: { employeeId: id, contactType: ContactType.CURRENT_ADDRESS } },
          update: { addressLine1: dto.currentAddress },
          create: { employeeId: id, contactType: ContactType.CURRENT_ADDRESS, addressLine1: dto.currentAddress },
        });
      }

      if (dto.emergencyContactName !== undefined || dto.emergencyContactPhone !== undefined) {
        await tx.employeeContact.upsert({
          where: { employeeId_contactType: { employeeId: id, contactType: ContactType.EMERGENCY } },
          update: {
            name: dto.emergencyContactName,
            relationship: dto.emergencyContactRelation,
            phone: dto.emergencyContactPhone,
          },
          create: {
            employeeId: id,
            contactType: ContactType.EMERGENCY,
            name: dto.emergencyContactName,
            relationship: dto.emergencyContactRelation,
            phone: dto.emergencyContactPhone,
          },
        });
      }

      const structuralChange =
        (dto.departmentId && dto.departmentId !== existing.departmentId) ||
        (dto.designationId && dto.designationId !== existing.designationId) ||
        (dto.employmentStatus && dto.employmentStatus !== existing.employmentStatus) ||
        (dto.reportingManagerId !== undefined && dto.reportingManagerId !== existing.reportingManagerId);

      if (structuralChange) {
        await tx.employmentHistory.create({
          data: {
            employeeId: id,
            effectiveDate: new Date(),
            changeType: 'PROFILE_UPDATE',
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            managerId: emp.reportingManagerId,
            workLocation: emp.workLocation,
            status: emp.employmentStatus,
            remarks: dto.changeRemarks || 'Employment details updated',
            changedById: actor.userId,
          },
        });
      }

      return emp;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: id,
      beforeData: existing,
      afterData: updated,
    });

    return this.sanitizeEmployeeRecord(updated, actor);
  }

  async deactivate(id: string, dto: DeactivateEmployeeDto, actor: AuthUserContext) {
    const existing = await this.prisma.employee.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Employee not found');

    const exitDate = dto.exitDate ? new Date(dto.exitDate) : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: {
          employmentStatus: EmploymentStatus.INACTIVE,
          exitDate,
        },
      });
      if (emp.userId) {
        await tx.user.update({
          where: { id: emp.userId },
          data: { status: UserStatus.INACTIVE, tokenVersion: { increment: 1 } },
        });
        await tx.refreshToken.updateMany({
          where: { userId: emp.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await tx.employmentHistory.create({
        data: {
          employeeId: id,
          effectiveDate: exitDate,
          changeType: 'DEACTIVATED',
          status: EmploymentStatus.INACTIVE,
          remarks: dto.reason,
          changedById: actor.userId,
        },
      });
      return emp;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_DEACTIVATED',
      entityType: 'Employee',
      entityId: id,
      beforeData: { employmentStatus: existing.employmentStatus },
      afterData: { employmentStatus: updated.employmentStatus, exitDate, reason: dto.reason },
    });

    return updated;
  }

  async reactivate(id: string, actor: AuthUserContext) {
    const existing = await this.prisma.employee.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Employee not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: { employmentStatus: EmploymentStatus.ACTIVE, exitDate: null },
      });
      if (emp.userId) {
        await tx.user.update({
          where: { id: emp.userId },
          data: { status: UserStatus.ACTIVE, failedLoginAttempts: 0, lockedUntil: null },
        });
      }
      await tx.employmentHistory.create({
        data: {
          employeeId: id,
          effectiveDate: new Date(),
          changeType: 'REACTIVATED',
          status: EmploymentStatus.ACTIVE,
          remarks: 'Employee reactivated by HR Admin',
          changedById: actor.userId,
        },
      });
      return emp;
    });

    await this.auditLogs.log({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'EMPLOYEE_REACTIVATED',
      entityType: 'Employee',
      entityId: id,
      beforeData: { employmentStatus: existing.employmentStatus },
      afterData: { employmentStatus: updated.employmentStatus },
    });

    return updated;
  }

  async exportCsv(query: EmployeeQueryDto, actor: AuthUserContext): Promise<string> {
    const res = await this.findAll({ ...query, page: 1, limit: 5000 } as EmployeeQueryDto, actor);
    const records = res.data.map((e: any) => ({
      EmployeeCode: e.employeeCode,
      FirstName: e.firstName,
      LastName: e.lastName,
      WorkEmail: e.workEmail,
      Phone: e.phone,
      Department: e.department?.name ?? '',
      Designation: e.designation?.title ?? '',
      EmploymentType: e.employmentType,
      Status: e.employmentStatus,
      WorkLocation: e.workLocation,
      JoiningDate: new Date(e.joiningDate).toISOString().slice(0, 10),
    }));
    return stringify(records, { header: true });
  }

  async importCsv(buffer: Buffer, actor: AuthUserContext) {
    const rows = parse(buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    const departments = await this.prisma.department.findMany({ where: { deletedAt: null } });
    const designations = await this.prisma.designation.findMany({ where: { deletedAt: null } });
    const deptByCode = new Map(departments.map((d) => [d.code.toUpperCase(), d.id]));
    const desigByCode = new Map(designations.map((d) => [d.code.toUpperCase(), d.id]));

    let imported = 0;
    const errors: Array<{ row: number; error: string }> = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        const deptId = deptByCode.get((r.departmentCode || '').toUpperCase());
        const desigId = desigByCode.get((r.designationCode || '').toUpperCase());
        if (!deptId) throw new Error(`Unknown departmentCode: ${r.departmentCode}`);
        if (!desigId) throw new Error(`Unknown designationCode: ${r.designationCode}`);

        await this.create(
          {
            employeeCode: r.employeeCode,
            firstName: r.firstName,
            lastName: r.lastName,
            workEmail: r.workEmail,
            phone: r.phone,
            joiningDate: r.joiningDate || new Date().toISOString().slice(0, 10),
            employmentType: (r.employmentType as EmploymentType) || EmploymentType.FULL_TIME,
            employmentStatus: (r.employmentStatus as EmploymentStatus) || EmploymentStatus.ACTIVE,
            departmentId: deptId,
            designationId: desigId,
            workLocation: r.workLocation || 'Bengaluru HQ',
            probationPeriodDays: 90,
            createUserAccount: true,
            roleCode: 'EMPLOYEE',
          },
          actor,
        );
        imported++;
      } catch (err) {
        errors.push({ row: i + 2, error: err instanceof Error ? err.message : String(err) });
      }
    }

    return { imported, failed: errors.length, errors };
  }
}
