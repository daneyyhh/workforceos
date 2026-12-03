import {
  AccrualFrequency,
  AssetCondition,
  AssetStatus,
  AttendanceSource,
  AttendanceStatus,
  CandidateStage,
  ClientProjectStatus,
  ClientStatus,
  EmploymentStatus,
  EmploymentType,
  Gender,
  HolidayType,
  LeaveRequestStatus,
  PermissionAction,
  PermissionScope,
  Prisma,
  PrismaClient,
  ReviewCycleType,
  SalaryCalculationType,
  SalaryComponentType,
  TaskStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { LEAVE_CATEGORIES, PERMISSION_ACTIONS, PERMISSION_MODULES, SYSTEM_ROLES } from '@workforceos/shared';
import { seedLegalFoundation } from './legal-seed-data';

const prisma = new PrismaClient();

type GrantMatrix = Record<
  string,
  Array<{ module: string; actions: PermissionAction[]; scope: PermissionScope }>
>;

const ROLE_DEFINITIONS = [
  {
    code: SYSTEM_ROLES.HR_ADMIN,
    name: 'HR Admin',
    description: 'Complete administrative, employee lifecycle, organizational, compliance, and RBAC control across WorkforceOS',
    isSystem: true,
  },
  {
    code: SYSTEM_ROLES.FINANCE,
    name: 'Finance',
    description: 'Financial operations, salary structures, payroll processing, payslips, FnF settlements, and statutory reporting',
    isSystem: true,
  },
  {
    code: SYSTEM_ROLES.MANAGER,
    name: 'Manager',
    description: 'Department and team management: scoped directory, attendance/leave/shift approvals, goals, reviews, and department hiring requests',
    isSystem: true,
  },
  {
    code: SYSTEM_ROLES.EMPLOYEE,
    name: 'Employee',
    description: 'Personal self-service access to profile, attendance, leave requests, payslips, documents, assigned assets, and self reviews',
    isSystem: true,
  },
];

const ROLE_GRANTS: GrantMatrix = {
  [SYSTEM_ROLES.HR_ADMIN]: PERMISSION_MODULES.map((m) => ({
    module: m,
    actions: [...PERMISSION_ACTIONS] as PermissionAction[],
    scope: PermissionScope.ALL,
  })),
  [SYSTEM_ROLES.FINANCE]: [
    { module: 'dashboard', actions: ['READ'], scope: 'ALL' },
    { module: 'employees', actions: ['READ'], scope: 'ALL' },
    { module: 'employee_financial', actions: ['CREATE', 'READ', 'UPDATE', 'EXPORT'], scope: 'ALL' },
    { module: 'departments', actions: ['READ'], scope: 'ALL' },
    { module: 'designations', actions: ['READ'], scope: 'ALL' },
    { module: 'organization', actions: ['READ'], scope: 'ALL' },
    { module: 'holidays', actions: ['READ'], scope: 'ALL' },
    { module: 'attendance', actions: ['CREATE'], scope: 'SELF' },
    { module: 'attendance', actions: ['READ'], scope: 'ALL' },
    { module: 'shifts', actions: ['READ'], scope: 'SELF' },
    { module: 'leave', actions: ['CREATE'], scope: 'SELF' },
    { module: 'leave', actions: ['READ'], scope: 'ALL' },
    { module: 'payroll', actions: ['CREATE', 'READ', 'UPDATE', 'PROCESS', 'EXPORT'], scope: 'ALL' },
    { module: 'offboarding', actions: ['CREATE'], scope: 'SELF' },
    { module: 'offboarding', actions: ['READ', 'PROCESS'], scope: 'ALL' },
    { module: 'documents', actions: ['READ', 'CREATE'], scope: 'SELF' },
    { module: 'notifications', actions: ['READ', 'UPDATE'], scope: 'SELF' },
    { module: 'reports', actions: ['READ', 'EXPORT'], scope: 'ALL' },
    { module: 'clients', actions: ['READ', 'EXPORT'], scope: 'ALL' },
    { module: 'legal', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'audit_logs', actions: ['READ'], scope: 'ALL' },
    { module: 'settings', actions: ['READ'], scope: 'ALL' },
  ],
  [SYSTEM_ROLES.MANAGER]: [
    { module: 'dashboard', actions: ['READ'], scope: 'DEPARTMENT' },
    { module: 'employees', actions: ['READ'], scope: 'DEPARTMENT' },
    { module: 'departments', actions: ['READ'], scope: 'ALL' },
    { module: 'designations', actions: ['READ'], scope: 'ALL' },
    { module: 'organization', actions: ['READ'], scope: 'ALL' },
    { module: 'attendance', actions: ['CREATE'], scope: 'SELF' },
    { module: 'attendance', actions: ['READ', 'APPROVE', 'REJECT'], scope: 'DEPARTMENT' },
    { module: 'shifts', actions: ['READ', 'UPDATE'], scope: 'DEPARTMENT' },
    { module: 'holidays', actions: ['READ'], scope: 'ALL' },
    { module: 'leave', actions: ['CREATE'], scope: 'SELF' },
    { module: 'leave', actions: ['READ', 'APPROVE', 'REJECT'], scope: 'DEPARTMENT' },
    { module: 'payroll', actions: ['READ'], scope: 'SELF' },
    { module: 'recruitment', actions: ['CREATE', 'READ'], scope: 'DEPARTMENT' },
    { module: 'candidates', actions: ['READ'], scope: 'DEPARTMENT' },
    { module: 'interviews', actions: ['READ', 'UPDATE'], scope: 'DEPARTMENT' },
    { module: 'onboarding', actions: ['READ', 'UPDATE'], scope: 'DEPARTMENT' },
    { module: 'offboarding', actions: ['READ', 'APPROVE'], scope: 'DEPARTMENT' },
    { module: 'performance', actions: ['CREATE', 'READ', 'UPDATE'], scope: 'DEPARTMENT' },
    { module: 'assets', actions: ['CREATE'], scope: 'SELF' },
    { module: 'assets', actions: ['READ'], scope: 'DEPARTMENT' },
    { module: 'documents', actions: ['READ', 'CREATE'], scope: 'SELF' },
    { module: 'clients', actions: ['READ'], scope: 'DEPARTMENT' },
    { module: 'legal', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'notifications', actions: ['READ', 'UPDATE'], scope: 'SELF' },
    { module: 'reports', actions: ['READ', 'EXPORT'], scope: 'DEPARTMENT' },
  ],
  [SYSTEM_ROLES.EMPLOYEE]: [
    { module: 'dashboard', actions: ['READ'], scope: 'SELF' },
    { module: 'employees', actions: ['READ', 'UPDATE'], scope: 'SELF' },
    { module: 'departments', actions: ['READ'], scope: 'ALL' },
    { module: 'designations', actions: ['READ'], scope: 'ALL' },
    { module: 'organization', actions: ['READ'], scope: 'ALL' },
    { module: 'attendance', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'shifts', actions: ['READ'], scope: 'SELF' },
    { module: 'holidays', actions: ['READ'], scope: 'ALL' },
    { module: 'leave', actions: ['CREATE', 'READ', 'UPDATE'], scope: 'SELF' },
    { module: 'payroll', actions: ['READ'], scope: 'SELF' },
    { module: 'onboarding', actions: ['READ', 'UPDATE'], scope: 'SELF' },
    { module: 'offboarding', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'performance', actions: ['READ', 'UPDATE'], scope: 'SELF' },
    { module: 'assets', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'clients', actions: ['READ'], scope: 'SELF' },
    { module: 'documents', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'legal', actions: ['CREATE', 'READ'], scope: 'SELF' },
    { module: 'notifications', actions: ['READ', 'UPDATE'], scope: 'SELF' },
  ],
};

async function seedSystemData() {
  console.log('Seeding system reference data...');

  // 1. Company Settings
  const existingSettings = await prisma.companySetting.findFirst();
  if (!existingSettings) {
    await prisma.companySetting.create({
      data: {
        companyName: 'WorkforceOS India Pvt. Ltd.',
        legalName: 'WorkforceOS India Private Limited',
        registrationNumber: 'U72900KA2024PTC190412',
        panNumber: 'AAACW1234F',
        tanNumber: 'BLRW09876A',
        gstNumber: '29AAACW1234F1Z5',
        pfEstablishmentCode: 'BGBNG1234567000',
        esiCode: '53001234560000999',
        email: 'hr@workforceos.in',
        phone: '+91 80 4123 8900',
        website: 'https://workforceos.in',
        addressLine1: '14th Floor, Prestige Tech Park, Outer Ring Road',
        addressLine2: 'Marathahalli',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560103',
        country: 'India',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        workingDays: [1, 2, 3, 4, 5],
        officeStartTime: '09:30',
        officeEndTime: '18:30',
        attendanceGraceMinutes: 15,
        halfDayMinutes: 240,
        overtimeThresholdMins: 540,
        leaveYearStartMonth: 1,
        payrollDayOfMonth: 1,
      },
    });
  }

  // 2. Permissions
  const permissionMap = new Map<string, string>();
  for (const moduleName of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      const perm = await prisma.permission.upsert({
        where: { module_action: { module: moduleName, action: action as PermissionAction } },
        update: {},
        create: {
          module: moduleName,
          action: action as PermissionAction,
          description: `${action} access on ${moduleName}`,
        },
      });
      permissionMap.set(`${moduleName}:${action}`, perm.id);
    }
  }

  // 3. Roles & RolePermissions
  const roleMap = new Map<string, string>();
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: { name: roleDef.name, description: roleDef.description },
      create: roleDef,
    });
    roleMap.set(role.code, role.id);

    const grants = ROLE_GRANTS[role.code] ?? [];
    const desiredPermIds: string[] = [];
    for (const grant of grants) {
      for (const action of grant.actions) {
        const permId = permissionMap.get(`${grant.module}:${action}`);
        if (!permId) continue;
        desiredPermIds.push(permId);
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: { scope: grant.scope },
          create: { roleId: role.id, permissionId: permId, scope: grant.scope },
        });
      }
    }
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permission: { module: { in: [...PERMISSION_MODULES] } },
        permissionId: { notIn: desiredPermIds },
      },
    });
  }

  // 4. Leave Types & Default Policies
  const leaveTypeMap = new Map<string, string>();
  const policyDefaults: Record<
    string,
    { entitlement: string; freq: AccrualFrequency; carry: boolean; maxCarry: string; hrApproval: boolean; gender?: Gender }
  > = {
    CL: { entitlement: '12.00', freq: AccrualFrequency.MONTHLY, carry: false, maxCarry: '0.00', hrApproval: false },
    SL: { entitlement: '10.00', freq: AccrualFrequency.ANNUAL, carry: false, maxCarry: '0.00', hrApproval: false },
    EL: { entitlement: '18.00', freq: AccrualFrequency.MONTHLY, carry: true, maxCarry: '30.00', hrApproval: false },
    AL: { entitlement: '15.00', freq: AccrualFrequency.ANNUAL, carry: true, maxCarry: '15.00', hrApproval: false },
    LWP: { entitlement: '365.00', freq: AccrualFrequency.NONE, carry: false, maxCarry: '0.00', hrApproval: true },
    ML: { entitlement: '182.00', freq: AccrualFrequency.NONE, carry: false, maxCarry: '0.00', hrApproval: true, gender: Gender.FEMALE },
    PL: { entitlement: '15.00', freq: AccrualFrequency.NONE, carry: false, maxCarry: '0.00', hrApproval: true, gender: Gender.MALE },
    CO: { entitlement: '12.00', freq: AccrualFrequency.NONE, carry: false, maxCarry: '0.00', hrApproval: false },
  };

  for (const cat of LEAVE_CATEGORIES) {
    const lt = await prisma.leaveType.upsert({
      where: { code: cat.code },
      update: { name: cat.name, isPaid: cat.isPaid },
      create: {
        code: cat.code,
        name: cat.name,
        isPaid: cat.isPaid,
        description: `${cat.name} category`,
        colorHex: cat.isPaid ? '#2563EB' : '#DC2626',
      },
    });
    leaveTypeMap.set(cat.code, lt.id);

    const pDef = policyDefaults[cat.code];
    const existingPolicy = await prisma.leavePolicy.findFirst({ where: { leaveTypeId: lt.id, isActive: true } });
    if (!existingPolicy && pDef) {
      await prisma.leavePolicy.create({
        data: {
          leaveTypeId: lt.id,
          name: `Standard ${cat.name} Policy`,
          annualEntitlement: new Prisma.Decimal(pDef.entitlement),
          accrualFrequency: pDef.freq,
          allowCarryForward: pDef.carry,
          maxCarryForward: new Prisma.Decimal(pDef.maxCarry),
          allowHalfDay: cat.code !== 'ML' && cat.code !== 'PL',
          requiresHrApproval: pDef.hrApproval,
          minNoticeDays: cat.code === 'EL' || cat.code === 'AL' ? 3 : 0,
          applicableGender: pDef.gender ?? null,
          effectiveFrom: new Date('2026-01-01'),
        },
      });
    }
  }

  // 5. Salary Components & Default Structure
  const componentsData: Array<{
    code: string;
    name: string;
    type: SalaryComponentType;
    calc: SalaryCalculationType;
    val: string;
    taxable: boolean;
    statutory: boolean;
    order: number;
  }> = [
    { code: 'BASIC', name: 'Basic Salary', type: 'EARNING', calc: 'PERCENTAGE_OF_GROSS', val: '50.00', taxable: true, statutory: false, order: 1 },
    { code: 'HRA', name: 'House Rent Allowance (HRA)', type: 'EARNING', calc: 'PERCENTAGE_OF_BASIC', val: '40.00', taxable: true, statutory: false, order: 2 },
    { code: 'CONVEYANCE', name: 'Conveyance Allowance', type: 'EARNING', calc: 'FIXED', val: '1600.00', taxable: true, statutory: false, order: 3 },
    { code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', type: 'EARNING', calc: 'FIXED', val: '0.00', taxable: true, statutory: false, order: 4 },
    { code: 'BONUS', name: 'Performance Bonus', type: 'EARNING', calc: 'FIXED', val: '0.00', taxable: true, statutory: false, order: 5 },
    { code: 'OVERTIME', name: 'Overtime Pay', type: 'EARNING', calc: 'FIXED', val: '0.00', taxable: true, statutory: false, order: 6 },
    { code: 'PF_EMPLOYEE', name: 'Provident Fund (EPF)', type: 'DEDUCTION', calc: 'STATUTORY', val: '12.00', taxable: false, statutory: true, order: 7 },
    { code: 'ESI_EMPLOYEE', name: 'Employee State Insurance (ESI)', type: 'DEDUCTION', calc: 'STATUTORY', val: '0.75', taxable: false, statutory: true, order: 8 },
    { code: 'PT', name: 'Professional Tax (PT)', type: 'DEDUCTION', calc: 'STATUTORY', val: '200.00', taxable: false, statutory: true, order: 9 },
    { code: 'TDS', name: 'Income Tax (TDS)', type: 'DEDUCTION', calc: 'STATUTORY', val: '0.00', taxable: false, statutory: true, order: 10 },
    { code: 'LWP_DEDUCTION', name: 'Unpaid Leave Adjustment', type: 'DEDUCTION', calc: 'FIXED', val: '0.00', taxable: false, statutory: false, order: 11 },
  ];

  const componentIds = new Map<string, string>();
  for (const c of componentsData) {
    const comp = await prisma.salaryComponent.upsert({
      where: { code: c.code },
      update: { name: c.name, defaultValue: new Prisma.Decimal(c.val) },
      create: {
        code: c.code,
        name: c.name,
        type: c.type,
        calculationType: c.calc,
        defaultValue: new Prisma.Decimal(c.val),
        isTaxable: c.taxable,
        isStatutory: c.statutory,
        displayOrder: c.order,
      },
    });
    componentIds.set(c.code, comp.id);
  }

  const stdStructure = await prisma.salaryStructure.upsert({
    where: { code: 'INDIA_STD_2026' },
    update: {},
    create: {
      code: 'INDIA_STD_2026',
      name: 'India Standard CTC Structure (2026)',
      description: 'Basic (50% Gross), HRA (40% Basic), Conveyance (₹1,600), Special Allowance balancing component, and configurable Indian statutory deductions',
    },
  });

  const structureItems: Array<{ code: string; calc: SalaryCalculationType; val: string; order: number }> = [
    { code: 'BASIC', calc: 'PERCENTAGE_OF_GROSS', val: '50.00', order: 1 },
    { code: 'HRA', calc: 'PERCENTAGE_OF_BASIC', val: '40.00', order: 2 },
    { code: 'CONVEYANCE', calc: 'FIXED', val: '1600.00', order: 3 },
    { code: 'SPECIAL_ALLOWANCE', calc: 'FIXED', val: '0.00', order: 4 },
    { code: 'PF_EMPLOYEE', calc: 'STATUTORY', val: '12.00', order: 5 },
    { code: 'ESI_EMPLOYEE', calc: 'STATUTORY', val: '0.75', order: 6 },
    { code: 'PT', calc: 'STATUTORY', val: '200.00', order: 7 },
    { code: 'TDS', calc: 'STATUTORY', val: '0.00', order: 8 },
  ];

  for (const item of structureItems) {
    const compId = componentIds.get(item.code)!;
    await prisma.salaryStructureItem.upsert({
      where: { salaryStructureId_componentId: { salaryStructureId: stdStructure.id, componentId: compId } },
      update: {},
      create: {
        salaryStructureId: stdStructure.id,
        componentId: compId,
        calculationType: item.calc,
        value: new Prisma.Decimal(item.val),
        sortOrder: item.order,
      },
    });
  }

  // 6. Configurable Effective-Dated Indian Statutory Rules
  const statutoryRules = [
    {
      code: 'EPF',
      name: 'Employees Provident Fund (EPF)',
      effectiveFrom: new Date('2026-01-01'),
      ruleConfig: {
        employeeRatePct: '12.00',
        employerRatePct: '12.00',
        wageCeiling: '15000.00',
        capAtCeiling: true,
      },
    },
    {
      code: 'ESI',
      name: 'Employee State Insurance (ESI)',
      effectiveFrom: new Date('2026-01-01'),
      ruleConfig: {
        employeeRatePct: '0.75',
        employerRatePct: '3.25',
        grossCeiling: '21000.00',
      },
    },
    {
      code: 'PT_KA',
      name: 'Karnataka Professional Tax',
      effectiveFrom: new Date('2026-01-01'),
      ruleConfig: {
        state: 'KA',
        slabs: [
          { minGross: '0', maxGross: '14999.99', monthlyTax: '0.00' },
          { minGross: '15000', maxGross: null, monthlyTax: '200.00' },
        ],
      },
    },
    {
      code: 'PT_MH',
      name: 'Maharashtra Professional Tax',
      effectiveFrom: new Date('2026-01-01'),
      ruleConfig: {
        state: 'MH',
        slabs: [
          { minGross: '0', maxGross: '7500.00', monthlyTax: '0.00' },
          { minGross: '7500.01', maxGross: '10000.00', monthlyTax: '175.00' },
          { minGross: '10000.01', maxGross: null, monthlyTax: '200.00', februaryTax: '300.00' },
        ],
      },
    },
    {
      code: 'TDS_NEW',
      name: 'Income Tax TDS — New Regime FY 2026-27',
      effectiveFrom: new Date('2026-04-01'),
      ruleConfig: {
        regime: 'NEW',
        standardDeduction: '75000.00',
        cessPct: '4.00',
        rebateMaxTaxableIncome: '1200000.00',
        slabs: [
          { min: '0', max: '400000', ratePct: '0' },
          { min: '400000', max: '800000', ratePct: '5' },
          { min: '800000', max: '1200000', ratePct: '10' },
          { min: '1200000', max: '1600000', ratePct: '15' },
          { min: '1600000', max: '2000000', ratePct: '20' },
          { min: '2000000', max: '2400000', ratePct: '25' },
          { min: '2400000', max: null, ratePct: '30' },
        ],
      },
    },
    {
      code: 'TDS_OLD',
      name: 'Income Tax TDS — Old Regime FY 2026-27',
      effectiveFrom: new Date('2026-04-01'),
      ruleConfig: {
        regime: 'OLD',
        standardDeduction: '50000.00',
        cessPct: '4.00',
        rebateMaxTaxableIncome: '500000.00',
        slabs: [
          { min: '0', max: '250000', ratePct: '0' },
          { min: '250000', max: '500000', ratePct: '5' },
          { min: '500000', max: '1000000', ratePct: '20' },
          { min: '1000000', max: null, ratePct: '30' },
        ],
      },
    },
  ];

  for (const rule of statutoryRules) {
    await prisma.payrollStatutoryRule.upsert({
      where: { code_effectiveFrom: { code: rule.code, effectiveFrom: rule.effectiveFrom } },
      update: { name: rule.name, ruleConfig: rule.ruleConfig },
      create: rule,
    });
  }

  // 7. Shifts
  const genShift = await prisma.shift.upsert({
    where: { code: 'GEN' },
    update: {},
    create: {
      code: 'GEN',
      name: 'General Shift (IST)',
      startTime: '09:30',
      endTime: '18:30',
      isOvernight: false,
      breakDurationMinutes: 60,
      graceMinutesLate: 15,
      graceMinutesEarly: 10,
      minFullDayMinutes: 480,
      minHalfDayMinutes: 240,
      weeklyOffDays: [0, 6],
    },
  });

  await prisma.shift.upsert({
    where: { code: 'MORN' },
    update: {},
    create: {
      code: 'MORN',
      name: 'Morning Operations Shift',
      startTime: '06:30',
      endTime: '15:30',
      isOvernight: false,
      breakDurationMinutes: 45,
      graceMinutesLate: 10,
      graceMinutesEarly: 10,
      minFullDayMinutes: 480,
      minHalfDayMinutes: 240,
      weeklyOffDays: [0, 6],
    },
  });

  await prisma.shift.upsert({
    where: { code: 'NIGHT' },
    update: {},
    create: {
      code: 'NIGHT',
      name: 'Overnight Support Shift',
      startTime: '22:00',
      endTime: '06:30',
      isOvernight: true,
      breakDurationMinutes: 45,
      graceMinutesLate: 15,
      graceMinutesEarly: 10,
      minFullDayMinutes: 450,
      minHalfDayMinutes: 240,
      weeklyOffDays: [0, 6],
    },
  });

  // 8. Rating Scale & Asset Categories
  const ratingScale = await prisma.ratingScale.upsert({
    where: { name: 'Enterprise 5-Point Scale' },
    update: {},
    create: {
      name: 'Enterprise 5-Point Scale',
      minScore: 1,
      maxScore: 5,
      isDefault: true,
      labels: {
        '1': 'Needs Significant Improvement',
        '2': 'Below Expectations',
        '3': 'Meets Expectations',
        '4': 'Exceeds Expectations',
        '5': 'Outstanding Impact',
      },
    },
  });

  const assetCats = [
    { code: 'LAPTOP', name: 'Laptops & Workstations', description: 'Corporate laptops and developer workstations' },
    { code: 'MONITOR', name: 'External Monitors', description: 'Desktop displays' },
    { code: 'MOBILE', name: 'Mobile Devices', description: 'Corporate smartphones and tablets' },
    { code: 'ACCESS_CARD', name: 'Access Badges', description: 'RFID office access cards' },
    { code: 'HEADSET', name: 'Peripherals & Audio', description: 'Headsets, docks, keyboards' },
  ];

  const assetCategoryMap = new Map<string, string>();
  for (const cat of assetCats) {
    const ac = await prisma.assetCategory.upsert({
      where: { code: cat.code },
      update: {},
      create: cat,
    });
    assetCategoryMap.set(cat.code, ac.id);
  }

  return {
    roleMap,
    leaveTypeMap,
    stdStructure,
    genShift,
    ratingScale,
    assetCategoryMap,
  };
}

async function seedDemoData(ctx: Awaited<ReturnType<typeof seedSystemData>>) {
  console.log('Seeding development demonstration dataset...');

  const passwordPlain = process.env.SEED_DEMO_PASSWORD || 'Workforce@123';
  const passwordHash = await bcrypt.hash(passwordPlain, 10);

  // Departments
  const deptSpecs = [
    { code: 'EXEC', name: 'Executive Management', description: 'Leadership & corporate governance' },
    { code: 'ENG', name: 'Engineering', description: 'Platform, backend, frontend, and DevOps engineering' },
    { code: 'HR', name: 'Human Resources', description: 'Talent acquisition, people operations, and compliance' },
    { code: 'FIN', name: 'Finance & Accounts', description: 'Payroll, statutory filings, and corporate finance' },
    { code: 'PROD', name: 'Product & Design', description: 'Product management and enterprise UX' },
  ];
  const deptMap = new Map<string, string>();
  for (const d of deptSpecs) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {},
      create: d,
    });
    deptMap.set(d.code, dept.id);
  }

  // Designations
  const desigSpecs = [
    { code: 'CEO', title: 'Chief Executive Officer', grade: 'L8', level: 8 },
    { code: 'VP_ENG', title: 'VP of Engineering', grade: 'L7', level: 7 },
    { code: 'HR_DIR', title: 'Head of Human Resources', grade: 'L6', level: 6 },
    { code: 'FIN_MGR', title: 'Finance Controller', grade: 'L6', level: 6 },
    { code: 'ENG_MGR', title: 'Engineering Manager', grade: 'L5', level: 5 },
    { code: 'TECH_LEAD', title: 'Team Lead - Software', grade: 'L4', level: 4 },
    { code: 'SR_SWE', title: 'Senior Software Engineer', grade: 'L3', level: 3 },
    { code: 'SWE', title: 'Software Engineer', grade: 'L2', level: 2 },
    { code: 'HR_EXEC', title: 'HR Executive', grade: 'L2', level: 2 },
    { code: 'PROD_DES', title: 'Product Designer', grade: 'L3', level: 3 },
  ];
  const desigMap = new Map<string, string>();
  for (const dg of desigSpecs) {
    const desig = await prisma.designation.upsert({
      where: { code: dg.code },
      update: {},
      create: dg,
    });
    desigMap.set(dg.code, desig.id);
  }

  // Teams
  const coreTeam = await prisma.team.upsert({
    where: { code: 'CORE_PLAT' },
    update: {},
    create: {
      code: 'CORE_PLAT',
      name: 'Core Platform Team',
      departmentId: deptMap.get('ENG')!,
      description: 'Core HRMS & financial systems engineering',
    },
  });

  // Employees & Users across all 4 RBAC roles
  const people = [
    {
      code: 'WOS-0001',
      firstName: 'Arjun',
      lastName: 'Mehta',
      email: 'admin@workforceos.in',
      role: SYSTEM_ROLES.HR_ADMIN,
      dept: 'EXEC',
      desig: 'CEO',
      gender: Gender.MALE,
      dob: '1984-05-14',
      joining: '2022-01-10',
      status: EmploymentStatus.ACTIVE,
      ctc: '3600000.00',
      managerCode: null,
      teamId: null,
    },
    {
      code: 'WOS-0002',
      firstName: 'Reuben',
      lastName: '',
      email: 'hr.admin@workforceos.in',
      role: SYSTEM_ROLES.HR_ADMIN,
      dept: 'HR',
      desig: 'HR_DIR',
      gender: Gender.MALE,
      dob: '1989-12-03',
      joining: '2022-04-01',
      status: EmploymentStatus.ACTIVE,
      ctc: '2100000.00',
      managerCode: 'WOS-0001',
      teamId: null,
    },
    {
      code: 'WOS-0003',
      firstName: 'Kavya',
      lastName: 'Iyer',
      email: 'hr.exec@workforceos.in',
      role: SYSTEM_ROLES.HR_ADMIN,
      dept: 'HR',
      desig: 'HR_EXEC',
      gender: Gender.FEMALE,
      dob: '1996-08-22',
      joining: '2024-02-12',
      status: EmploymentStatus.ACTIVE,
      ctc: '780000.00',
      managerCode: 'WOS-0002',
      teamId: null,
    },
    {
      code: 'WOS-0004',
      firstName: 'Rohan',
      lastName: 'Deshmukh',
      email: 'finance@workforceos.in',
      role: SYSTEM_ROLES.FINANCE,
      dept: 'FIN',
      desig: 'FIN_MGR',
      gender: Gender.MALE,
      dob: '1987-03-19',
      joining: '2022-07-15',
      status: EmploymentStatus.ACTIVE,
      ctc: '2400000.00',
      managerCode: 'WOS-0001',
      teamId: null,
    },
    {
      code: 'WOS-0005',
      firstName: 'Siddharth',
      lastName: 'Rao',
      email: 'manager@workforceos.in',
      role: SYSTEM_ROLES.MANAGER,
      dept: 'ENG',
      desig: 'ENG_MGR',
      gender: Gender.MALE,
      dob: '1988-11-30',
      joining: '2023-01-05',
      status: EmploymentStatus.ACTIVE,
      ctc: '2800000.00',
      managerCode: 'WOS-0001',
      teamId: coreTeam.id,
    },
    {
      code: 'WOS-0006',
      firstName: 'Ananya',
      lastName: 'Sharma',
      email: 'lead@workforceos.in',
      role: SYSTEM_ROLES.MANAGER,
      dept: 'ENG',
      desig: 'TECH_LEAD',
      gender: Gender.FEMALE,
      dob: '1993-04-11',
      joining: '2023-06-01',
      status: EmploymentStatus.ACTIVE,
      ctc: '1800000.00',
      managerCode: 'WOS-0005',
      teamId: coreTeam.id,
    },
    {
      code: 'WOS-0007',
      firstName: 'Vikram',
      lastName: 'Kulkarni',
      email: 'employee@workforceos.in',
      role: SYSTEM_ROLES.EMPLOYEE,
      dept: 'ENG',
      desig: 'SR_SWE',
      gender: Gender.MALE,
      dob: '1995-12-05',
      joining: '2024-03-04',
      status: EmploymentStatus.ACTIVE,
      ctc: '1440000.00',
      managerCode: 'WOS-0006',
      teamId: coreTeam.id,
    },
    {
      code: 'WOS-0008',
      firstName: 'Neha',
      lastName: 'Verma',
      email: 'neha.verma@workforceos.in',
      role: SYSTEM_ROLES.EMPLOYEE,
      dept: 'ENG',
      desig: 'SWE',
      gender: Gender.FEMALE,
      dob: '1998-07-18',
      joining: '2026-10-01',
      status: EmploymentStatus.PROBATION,
      ctc: '960000.00',
      managerCode: 'WOS-0006',
      teamId: coreTeam.id,
    },
    {
      code: 'WOS-0009',
      firstName: 'Aditya',
      lastName: 'Joshi',
      email: 'aditya.joshi@workforceos.in',
      role: SYSTEM_ROLES.EMPLOYEE,
      dept: 'PROD',
      desig: 'PROD_DES',
      gender: Gender.MALE,
      dob: '1994-09-25',
      joining: '2024-11-18',
      status: EmploymentStatus.ACTIVE,
      ctc: '1320000.00',
      managerCode: 'WOS-0001',
      teamId: null,
    },
  ];

  const empMap = new Map<string, { id: string; userId: string }>();

  for (const p of people) {
    const user = await prisma.user.upsert({
      where: { email: p.email },
      update: {},
      create: {
        email: p.email,
        passwordHash,
        status: UserStatus.ACTIVE,
      },
    });

    await prisma.userRole.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, roleId: ctx.roleMap.get(p.role)! },
    });

    await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });

    const emp = await prisma.employee.upsert({
      where: { employeeCode: p.code },
      update: {},
      create: {
        employeeCode: p.code,
        userId: user.id,
        firstName: p.firstName,
        lastName: p.lastName,
        dateOfBirth: new Date(p.dob),
        gender: p.gender,
        personalEmail: p.lastName
          ? `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}@gmail.com`
          : `${p.firstName.toLowerCase()}@gmail.com`,
        workEmail: p.email,
        phone: `+91 98450 ${String(10000 + people.indexOf(p) * 1111).slice(0, 5)}`,
        joiningDate: new Date(p.joining),
        employmentType: EmploymentType.FULL_TIME,
        employmentStatus: p.status,
        departmentId: deptMap.get(p.dept)!,
        designationId: desigMap.get(p.desig)!,
        teamId: p.teamId,
        workLocation: 'Bengaluru HQ',
        probationPeriodDays: 90,
        confirmationDate: p.status === EmploymentStatus.ACTIVE ? new Date(p.joining) : null,
        bankName: 'HDFC Bank',
        bankAccountHolder: [p.firstName, p.lastName].filter(Boolean).join(' '),
        bankAccountNumber: `50100${String(100000 + people.indexOf(p) * 1357)}`,
        ifscCode: 'HDFC0000140',
        panNumber: `ABCDE${1234 + people.indexOf(p)}F`,
      },
    });

    empMap.set(p.code, { id: emp.id, userId: user.id });

    await prisma.employeeContact.upsert({
      where: { employeeId_contactType: { employeeId: emp.id, contactType: 'CURRENT_ADDRESS' } },
      update: {},
      create: {
        employeeId: emp.id,
        contactType: 'CURRENT_ADDRESS',
        addressLine1: 'Indiranagar 100ft Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
    });

    // Shift assignment
    const existingShiftAssign = await prisma.employeeShiftAssignment.findFirst({ where: { employeeId: emp.id } });
    if (!existingShiftAssign) {
      await prisma.employeeShiftAssignment.create({
        data: {
          employeeId: emp.id,
          shiftId: ctx.genShift.id,
          effectiveFrom: new Date('2026-01-01'),
        },
      });
    }

    // Salary Assignment
    const existingSalary = await prisma.employeeSalaryAssignment.findFirst({ where: { employeeId: emp.id } });
    if (!existingSalary) {
      const annual = Number(p.ctc);
      const monthly = Math.round((annual / 12) * 100) / 100;
      const basic = Math.round(monthly * 0.5 * 100) / 100;
      const hra = Math.round(basic * 0.4 * 100) / 100;
      const conv = 1600;
      const special = Math.max(0, Math.round((monthly - basic - hra - conv) * 100) / 100);
      await prisma.employeeSalaryAssignment.create({
        data: {
          employeeId: emp.id,
          salaryStructureId: ctx.stdStructure.id,
          effectiveFrom: new Date('2026-01-01'),
          annualCtc: new Prisma.Decimal(p.ctc),
          monthlyGross: new Prisma.Decimal(monthly.toFixed(2)),
          revisionReason: 'Initial Compensation Assignment',
          taxRegime: 'NEW',
          pfApplicable: true,
          esiApplicable: monthly <= 21000,
          ptState: 'KA',
          componentSnapshot: {
            BASIC: basic.toFixed(2),
            HRA: hra.toFixed(2),
            CONVEYANCE: conv.toFixed(2),
            SPECIAL_ALLOWANCE: special.toFixed(2),
          },
        },
      });
    }

    // Leave Balances for 2026
    const currentYear = 2026;
    const balanceAllocation: Array<{ code: string; days: string }> = [
      { code: 'CL', days: '12.00' },
      { code: 'SL', days: '10.00' },
      { code: 'EL', days: '18.00' },
      { code: 'AL', days: '15.00' },
    ];
    for (const bal of balanceAllocation) {
      const ltId = ctx.leaveTypeMap.get(bal.code)!;
      await prisma.leaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: ltId, year: currentYear } },
        update: {},
        create: {
          employeeId: emp.id,
          leaveTypeId: ltId,
          year: currentYear,
          allocatedDays: new Prisma.Decimal(bal.days),
          accruedDays: new Prisma.Decimal(bal.days),
          availableDays: new Prisma.Decimal(bal.days),
        },
      });
    }
  }

  // Link Reporting Managers, Dept Heads & Team Lead
  for (const p of people) {
    if (p.managerCode && empMap.has(p.managerCode)) {
      await prisma.employee.update({
        where: { id: empMap.get(p.code)!.id },
        data: { reportingManagerId: empMap.get(p.managerCode)!.id },
      });
    }
  }
  await prisma.department.update({ where: { id: deptMap.get('ENG')! }, data: { headEmployeeId: empMap.get('WOS-0005')!.id } });
  await prisma.department.update({ where: { id: deptMap.get('HR')! }, data: { headEmployeeId: empMap.get('WOS-0002')!.id } });
  await prisma.department.update({ where: { id: deptMap.get('FIN')! }, data: { headEmployeeId: empMap.get('WOS-0004')!.id } });
  await prisma.team.update({ where: { id: coreTeam.id }, data: { leadId: empMap.get('WOS-0006')!.id } });

  // Holidays 2026
  const holidays2026 = [
    { name: 'Republic Day', date: '2026-01-26', type: HolidayType.NATIONAL },
    { name: 'Holi', date: '2026-03-04', type: HolidayType.REGIONAL },
    { name: 'Independence Day', date: '2026-08-15', type: HolidayType.NATIONAL },
    { name: 'Gandhi Jayanti', date: '2026-10-02', type: HolidayType.NATIONAL },
    { name: 'Karnataka Rajyotsava', date: '2026-11-01', type: HolidayType.REGIONAL },
    { name: 'Diwali', date: '2026-11-08', type: HolidayType.NATIONAL },
    { name: 'Christmas Day', date: '2026-12-25', type: HolidayType.COMPANY },
  ];
  for (const h of holidays2026) {
    await prisma.holiday.upsert({
      where: { date_name: { date: new Date(h.date), name: h.name } },
      update: {},
      create: { name: h.name, date: new Date(h.date), type: h.type },
    });
  }

  // Recent Attendance Records (past 5 weekdays in Nov 2026)
  const sampleDates = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
  for (const p of people) {
    const empId = empMap.get(p.code)!.id;
    for (const dateStr of sampleDates) {
      const checkIn = new Date(`${dateStr}T04:05:00.000Z`); // 09:35 IST
      const checkOut = new Date(`${dateStr}T13:15:00.000Z`); // 18:45 IST
      await prisma.attendanceRecord.upsert({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: new Date(dateStr) } },
        update: {},
        create: {
          employeeId: empId,
          shiftId: ctx.genShift.id,
          attendanceDate: new Date(dateStr),
          checkInAt: checkIn,
          checkOutAt: checkOut,
          workedMinutes: 490,
          breakMinutes: 60,
          lateMinutes: 0,
          earlyDepartureMinutes: 0,
          overtimeMinutes: 10,
          status: AttendanceStatus.PRESENT,
          source: AttendanceSource.WEB,
        },
      });
    }
  }

  // Pending Leave Request for demo workflow
  const vikramId = empMap.get('WOS-0007')!.id;
  const existingLeave = await prisma.leaveRequest.findFirst({ where: { employeeId: vikramId } });
  if (!existingLeave) {
    await prisma.leaveRequest.create({
      data: {
        employeeId: vikramId,
        leaveTypeId: ctx.leaveTypeMap.get('CL')!,
        startDate: new Date('2026-12-10'),
        endDate: new Date('2026-12-11'),
        totalDays: new Prisma.Decimal('2.00'),
        reason: 'Family function in Pune',
        status: LeaveRequestStatus.PENDING_MANAGER,
      },
    });
  }

  // Job Opening & Candidate
  const job = await prisma.jobOpening.upsert({
    where: { code: 'JOB-ENG-2026-01' },
    update: {},
    create: {
      code: 'JOB-ENG-2026-01',
      title: 'Senior Full-Stack Engineer (TypeScript / NestJS / Next.js)',
      departmentId: deptMap.get('ENG')!,
      designationId: desigMap.get('SR_SWE')!,
      employmentType: EmploymentType.FULL_TIME,
      openPositions: 2,
      location: 'Bengaluru (Hybrid)',
      salaryRangeMin: new Prisma.Decimal('1600000.00'),
      salaryRangeMax: new Prisma.Decimal('2400000.00'),
      description: 'Build scalable enterprise HR and payroll workflows on PostgreSQL, NestJS, and Next.js.',
      requirements: '5+ years in TypeScript, React, Node.js, relational databases, and automated testing.',
      qualifications: 'B.E./B.Tech in Computer Science or equivalent practical experience',
      skills: ['TypeScript', 'NestJS', 'Next.js', 'PostgreSQL', 'Prisma'],
      experienceMinYrs: new Prisma.Decimal('4.0'),
      experienceMaxYrs: new Prisma.Decimal('8.0'),
      publishedAt: new Date(),
    },
  });

  const karthik = await prisma.candidate.upsert({
    where: { email: 'karthik.subramanian@example.in' },
    update: {},
    create: {
      jobOpeningId: job.id,
      firstName: 'Karthik',
      lastName: 'Subramanian',
      email: 'karthik.subramanian@example.in',
      phone: '+91 99001 23456',
      location: 'Bengaluru',
      currentCompany: 'FinStack Technologies',
      totalExperienceYrs: new Prisma.Decimal('5.5'),
      qualifications: 'B.Tech CSE, NIT Surathkal',
      skills: ['TypeScript', 'React', 'NestJS', 'PostgreSQL'],
      currentCtc: new Prisma.Decimal('1750000.00'),
      expectedCtc: new Prisma.Decimal('2150000.00'),
      noticePeriodDays: 30,
      source: 'LinkedIn',
      stage: CandidateStage.SHORTLISTED,
    },
  });

  const existingApp = await prisma.candidateApplication.findUnique({
    where: { candidateId_jobOpeningId: { candidateId: karthik.id, jobOpeningId: job.id } },
  });
  if (!existingApp) {
    const app = await prisma.candidateApplication.create({
      data: {
        candidateId: karthik.id,
        jobOpeningId: job.id,
        stage: CandidateStage.SHORTLISTED,
        source: 'LinkedIn',
      },
    });
    await prisma.recruitmentStageHistory.create({
      data: {
        candidateId: karthik.id,
        applicationId: app.id,
        jobOpeningId: job.id,
        fromStage: null,
        toStage: CandidateStage.SHORTLISTED,
        notes: 'Shortlisted after initial technical profile review',
      },
    });
  }

  // Assets
  const laptopCatId = ctx.assetCategoryMap.get('LAPTOP')!;
  const laptop1 = await prisma.asset.upsert({
    where: { assetTag: 'WOS-LAP-001' },
    update: {},
    create: {
      assetTag: 'WOS-LAP-001',
      name: 'MacBook Pro 14 M3 Pro',
      categoryId: laptopCatId,
      brand: 'Apple',
      model: 'A2992',
      serialNumber: 'C02YM123JG5H',
      purchaseDate: new Date('2024-02-15'),
      purchaseCost: new Prisma.Decimal('199900.00'),
      warrantyExpiry: new Date('2027-02-15'),
      condition: AssetCondition.GOOD,
      status: AssetStatus.ALLOCATED,
    },
  });
  await prisma.asset.upsert({
    where: { assetTag: 'WOS-LAP-002' },
    update: {},
    create: {
      assetTag: 'WOS-LAP-002',
      name: 'ThinkPad X1 Carbon Gen 12',
      categoryId: laptopCatId,
      brand: 'Lenovo',
      model: '21KC',
      serialNumber: 'PF4X9012',
      purchaseDate: new Date('2026-01-10'),
      purchaseCost: new Prisma.Decimal('148500.00'),
      warrantyExpiry: new Date('2029-01-10'),
      condition: AssetCondition.NEW,
      status: AssetStatus.AVAILABLE,
    },
  });

  const existingAlloc = await prisma.assetAllocation.findFirst({ where: { assetId: laptop1.id, returnedAt: null } });
  if (!existingAlloc) {
    await prisma.assetAllocation.create({
      data: {
        assetId: laptop1.id,
        employeeId: vikramId,
        conditionOnIssue: AssetCondition.GOOD,
        notes: 'Primary engineering workstation',
      },
    });
  }

  // Onboarding for Probation Employee (Neha Verma)
  const nehaId = empMap.get('WOS-0008')!.id;
  const existingOnboard = await prisma.onboardingProcess.findUnique({ where: { employeeId: nehaId } });
  if (!existingOnboard) {
    await prisma.onboardingProcess.create({
      data: {
        employeeId: nehaId,
        startDate: new Date('2026-10-01'),
        probationEndDate: new Date('2026-12-30'),
        assignedBuddyEmpId: vikramId,
        tasks: {
          create: [
            { title: 'Submit PAN, Aadhaar, and Educational Certificates', category: 'DOCUMENTS', status: TaskStatus.COMPLETED, completedAt: new Date('2026-10-02'), sortOrder: 1 },
            { title: 'Sign Employment Agreement & NDA', category: 'CONTRACT', status: TaskStatus.COMPLETED, completedAt: new Date('2026-10-02'), sortOrder: 2 },
            { title: 'Acknowledge Information Security & PoSH Policy', category: 'POLICY', status: TaskStatus.PENDING, sortOrder: 3 },
            { title: '90-Day Probation Confirmation Review', category: 'PROBATION', dueDate: new Date('2026-12-28'), status: TaskStatus.PENDING, sortOrder: 4 },
          ],
        },
      },
    });
  }

  // Performance Cycle & Goal
  const cycle = await prisma.performanceCycle.upsert({
    where: { name: 'Q4 2026 Performance Review' },
    update: {},
    create: {
      name: 'Q4 2026 Performance Review',
      cycleType: ReviewCycleType.QUARTERLY,
      startDate: new Date('2026-10-01'),
      endDate: new Date('2026-12-31'),
      ratingScaleId: ctx.ratingScale.id,
    },
  });

  const existingGoal = await prisma.performanceGoal.findFirst({ where: { employeeId: vikramId, cycleId: cycle.id } });
  if (!existingGoal) {
    await prisma.performanceGoal.create({
      data: {
        employeeId: vikramId,
        cycleId: cycle.id,
        title: 'Deliver Payroll Decimal Precision & Audit Trail',
        kpiMetric: 'Zero floating-point discrepancies across payroll runs',
        targetValue: '100% test coverage on statutory rules',
        weightage: new Prisma.Decimal('50.00'),
        progressPct: 80,
        status: 'ON_TRACK',
        dueDate: new Date('2026-12-20'),
      },
    });
  }

  // Company Policy
  await prisma.companyPolicy.upsert({
    where: { code: 'POL-POSH-2026' },
    update: {},
    create: {
      code: 'POL-POSH-2026',
      title: 'Prevention of Sexual Harassment (PoSH) Policy',
      version: '2.0',
      summary: 'Mandatory workplace safety, dignity, and Internal Complaints Committee (ICC) guidelines.',
      contentMarkdown: 'WorkforceOS India Pvt. Ltd. maintains zero tolerance toward workplace harassment under the Sexual Harassment of Women at Workplace Act, 2013.',
      effectiveDate: new Date('2026-01-01'),
    },
  });

  // Clients & Client Engagements (isolated Client Management domain)
  const client1 = await prisma.client.upsert({
    where: { code: 'CLT-0001' },
    update: {},
    create: {
      code: 'CLT-0001',
      name: 'FinBridge Payments India Pvt. Ltd.',
      industry: 'Financial Technology',
      contactPerson: 'Sandeep Kulkarni',
      email: 'accounts@finbridge.in',
      phone: '+91 22 6120 4400',
      gstNumber: '27AAACF4412D1Z9',
      panNumber: 'AAACF4412D',
      billingAddress: '8th Floor, One BKC, Bandra Kurla Complex',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      postalCode: '400051',
      contractStartDate: new Date('2026-01-01'),
      contractEndDate: new Date('2026-12-31'),
      monthlyRetainer: new Prisma.Decimal('850000.00'),
      currency: 'INR',
      status: ClientStatus.ACTIVE,
      notes: 'Enterprise core settlement & HR telemetry integration retainer.',
    },
  });

  const client2 = await prisma.client.upsert({
    where: { code: 'CLT-0002' },
    update: {},
    create: {
      code: 'CLT-0002',
      name: 'Kaveri Retail Logistics Ltd.',
      industry: 'Supply Chain & Logistics',
      contactPerson: 'Meenakshi Iyer',
      email: 'vendor.ops@kaverilogistics.in',
      phone: '+91 44 4012 9800',
      gstNumber: '33AAACK8819K1Z2',
      panNumber: 'AAACK8819K',
      billingAddress: 'Plot 24, Tidel Park IT Corridor, Taramani',
      city: 'Chennai',
      state: 'Tamil Nadu',
      country: 'India',
      postalCode: '600113',
      contractStartDate: new Date('2026-04-01'),
      contractEndDate: new Date('2027-03-31'),
      monthlyRetainer: new Prisma.Decimal('540000.00'),
      currency: 'INR',
      status: ClientStatus.ACTIVE,
      notes: 'Multi-warehouse biometric roster and analytics engagement.',
    },
  });

  const proj1 = await prisma.clientProject.upsert({
    where: { code: 'PRJ-FB-2026' },
    update: {},
    create: {
      clientId: client1.id,
      departmentId: deptMap.get('ENG') ?? null,
      code: 'PRJ-FB-2026',
      name: 'UPI Reconciliation Core Portal',
      description: 'Dedicated engineering & QA delivery squad for UPI settlement portal.',
      billingType: 'RETAINER',
      budgetAmount: new Prisma.Decimal('10200000.00'),
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      status: ClientProjectStatus.ACTIVE,
    },
  });

  const proj2 = await prisma.clientProject.upsert({
    where: { code: 'PRJ-KR-2026' },
    update: {},
    create: {
      clientId: client2.id,
      departmentId: deptMap.get('PROD') ?? null,
      code: 'PRJ-KR-2026',
      name: 'Hub Attendance & Shift Telemetry Suite',
      description: 'Design and product rollout for regional logistics hubs.',
      billingType: 'FIXED',
      budgetAmount: new Prisma.Decimal('3200000.00'),
      startDate: new Date('2026-04-01'),
      endDate: new Date('2026-12-31'),
      status: ClientProjectStatus.ACTIVE,
    },
  });

  const existingAssign = await prisma.clientAssignment.findFirst({
    where: { clientId: client1.id, employeeId: vikramId },
  });
  if (!existingAssign) {
    await prisma.clientAssignment.create({
      data: {
        clientId: client1.id,
        projectId: proj1.id,
        employeeId: vikramId,
        roleTitle: 'Lead Delivery Architect',
        allocationPercent: 50,
        startDate: new Date('2026-01-01'),
        isActive: true,
        notes: 'Primary technical point of contact for FinBridge integration.',
      },
    });
  }
  const adityaId = empMap.get('WOS-0009')?.id;
  if (adityaId) {
    const existingAssign2 = await prisma.clientAssignment.findFirst({
      where: { clientId: client2.id, employeeId: adityaId },
    });
    if (!existingAssign2) {
      await prisma.clientAssignment.create({
        data: {
          clientId: client2.id,
          projectId: proj2.id,
          employeeId: adityaId,
          roleTitle: 'Principal Product Designer',
          allocationPercent: 40,
          startDate: new Date('2026-04-01'),
          isActive: true,
          notes: 'UX & telemetry workflow lead for Kaveri hubs.',
        },
      });
    }
  }
}

async function main() {
  const ctx = await seedSystemData();
  const shouldSeedDemo = process.env.SEED_DEMO_DATA === 'true' || process.env.NODE_ENV !== 'production';
  if (shouldSeedDemo) {
    await seedDemoData(ctx);
  } else {
    // Production bootstrap admin only if explicitly missing
    const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@workforceos.in';
    const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (adminPass) {
      const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
      if (!existing) {
        const user = await prisma.user.create({
          data: {
            email: adminEmail,
            passwordHash: await bcrypt.hash(adminPass, 12),
            status: UserStatus.ACTIVE,
            mustChangePassword: true,
          },
        });
        await prisma.userRole.create({
          data: { userId: user.id, roleId: ctx.roleMap.get(SYSTEM_ROLES.HR_ADMIN)! },
        });
      }
    }
  }
  const hrAdmin = await prisma.user.findFirst({
    where: { userRole: { role: { code: SYSTEM_ROLES.HR_ADMIN } } },
    orderBy: { createdAt: 'asc' },
  });
  await seedLegalFoundation(prisma, hrAdmin?.id);
  console.log('WorkforceOS database seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
