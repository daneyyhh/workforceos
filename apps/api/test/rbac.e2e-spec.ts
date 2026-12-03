import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Four-Role RBAC E2E Authorization Matrix', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let hrCookie: string[] = [];
  let financeCookie: string[] = [];
  let managerCookie: string[] = [];
  let employeeCookie: string[] = [];

  let hrUserId = '';
  let hrEmpId = '';
  let financeEmpId = '';
  let managerEmpId = '';
  let employeeEmpId = '';
  let nehaEmpId = ''; // Sub-tree employee under manager (ENG dept)
  let adityaEmpId = ''; // Out-of-hierarchy employee (PROD dept, reports to CEO WOS-0001)

  let engDeptId = '';
  let hrDeptId = '';
  let srSweDesigId = '';

  const suffix = Date.now().toString().slice(-6);
  const cleanupUserEmails: string[] = [];
  const cleanupDocIds: string[] = [];
  const cleanupJobIds: string[] = [];
  const cleanupRunPeriods: Array<{ year: number; month: number }> = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    const loginAs = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: process.env.SEED_DEMO_PASSWORD || 'Workforce@123' })
        .expect(200);
      return {
        cookies: res.headers['set-cookie'] as unknown as string[],
        body: res.body.data,
      };
    };

    const [hr, fin, mgr, emp] = await Promise.all([
      loginAs('hr.admin@workforceos.in'),
      loginAs('finance@workforceos.in'),
      loginAs('manager@workforceos.in'),
      loginAs('employee@workforceos.in'),
    ]);

    hrCookie = hr.cookies;
    hrUserId = hr.body.user.id;
    hrEmpId = hr.body.user.employee.id;
    financeCookie = fin.cookies;
    financeEmpId = fin.body.user.employee.id;
    managerCookie = mgr.cookies;
    managerEmpId = mgr.body.user.employee.id;
    employeeCookie = emp.cookies;
    employeeEmpId = emp.body.user.employee.id;

    const [neha, aditya, engDept, hrDept, srSwe] = await Promise.all([
      prisma.employee.findUniqueOrThrow({ where: { employeeCode: 'WOS-0008' } }),
      prisma.employee.findUniqueOrThrow({ where: { employeeCode: 'WOS-0009' } }),
      prisma.department.findUniqueOrThrow({ where: { code: 'ENG' } }),
      prisma.department.findUniqueOrThrow({ where: { code: 'HR' } }),
      prisma.designation.findUniqueOrThrow({ where: { code: 'SR_SWE' } }),
    ]);

    nehaEmpId = neha.id;
    adityaEmpId = aditya.id;
    engDeptId = engDept.id;
    hrDeptId = hrDept.id;
    srSweDesigId = srSwe.id;
  });

  afterAll(async () => {
    for (const id of cleanupDocIds) {
      await prisma.employeeDocument.deleteMany({ where: { id } });
    }
    for (const id of cleanupJobIds) {
      await prisma.jobOpening.deleteMany({ where: { id } });
    }
    for (const p of cleanupRunPeriods) {
      await prisma.payrollRun.deleteMany({ where: { year: p.year, month: p.month } });
    }
    for (const email of cleanupUserEmails) {
      await prisma.user.deleteMany({ where: { email } });
    }
    await app.close();
  });

  it('enforces exact four-role inventory and blocks custom role creation or multi-role assignment', async () => {
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Cookie', hrCookie)
      .expect(200);

    const codes = rolesRes.body.data.map((r: any) => r.code).sort();
    expect(codes).toEqual(['EMPLOYEE', 'FINANCE', 'HR_ADMIN', 'MANAGER']);

    // Custom role creation is rejected
    await request(app.getHttpServer())
      .post('/api/v1/roles')
      .set('Cookie', hrCookie)
      .send({ code: 'SUPER_ADMIN', name: 'Super Admin' })
      .expect(400);

    // Multi-role assignment via /users is rejected
    const roleIds = rolesRes.body.data.slice(0, 2).map((r: any) => r.id);
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', hrCookie)
      .send({
        email: `multi.${suffix}@workforceos.in`,
        password: 'Password@123',
        roleIds,
      })
      .expect(400);

    // Non-HR Admin roles cannot read /roles or /users
    await request(app.getHttpServer()).get('/api/v1/roles').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/roles').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/roles').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/users').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/users').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/users').set('Cookie', employeeCookie).expect(403);
  });

  it('grants HR Admin complete cross-module administrative visibility and action access', async () => {
    await request(app.getHttpServer()).get('/api/v1/dashboard').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/employees').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/payroll/runs').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/talent/dashboard').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/assets').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/biometrics/devices').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/reports?type=recruitment').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/audit-logs').set('Cookie', hrCookie).expect(200);
  });

  it('grants Finance payroll/financial access while blocking recruitment, confidential HR, assets, and default payroll finalization', async () => {
    // Allowed financial endpoints
    await request(app.getHttpServer()).get('/api/v1/payroll/structures').set('Cookie', financeCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/payroll/components').set('Cookie', financeCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/payroll/statutory-rules').set('Cookie', financeCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/payroll/runs').set('Cookie', financeCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/reports?type=payroll').set('Cookie', financeCookie).expect(200);
    await request(app.getHttpServer()).get('/api/v1/settings/company').set('Cookie', financeCookie).expect(200);

    // Finance can view employee financial bank/PAN info for payroll, NOT employment history confidential tab or personal mutations
    const empDetail = await request(app.getHttpServer())
      .get(`/api/v1/employees/${employeeEmpId}`)
      .set('Cookie', financeCookie)
      .expect(200);
    expect(empDetail.body.data.bankAccountNumber).toBeDefined();
    expect(empDetail.body.data.employmentHistory).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Cookie', financeCookie)
      .send({ firstName: 'X', lastName: 'Y' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/employees/${employeeEmpId}/deactivate`)
      .set('Cookie', financeCookie)
      .send({})
      .expect(403);

    // Finance blocked from Recruitment, Performance, Assets, Biometrics, Settings updates, Leave policy
    await request(app.getHttpServer()).get('/api/v1/talent/dashboard').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/talent/jobs').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/talent/candidates').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/performance/reviews').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/assets').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/biometrics/devices').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/reports?type=recruitment').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/reports?type=assets').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/reports?type=performance').set('Cookie', financeCookie).expect(403);
    await request(app.getHttpServer())
      .patch('/api/v1/settings/company')
      .set('Cookie', financeCookie)
      .send({ city: 'Pune' })
      .expect(403);

    // Scoped audit logs: Finance only sees financial entity types (zero LOGIN / USER_UPDATED entries)
    const finLogs = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?limit=50')
      .set('Cookie', financeCookie)
      .expect(200);
    for (const log of finLogs.body.data) {
      expect([
        'PayrollRun',
        'PayrollItem',
        'PayrollAdjustment',
        'SalaryStructure',
        'SalaryComponent',
        'EmployeeSalaryAssignment',
        'OvertimeRequest',
        'OvertimeRecord',
        'OffboardingProcess',
      ]).toContain(log.entityType);
    }

    // Finance cannot download confidential or personal identity documents of other employees
    const confDoc = await prisma.employeeDocument.create({
      data: {
        employeeId: employeeEmpId,
        title: `RBAC Confidential Contract ${suffix}`,
        category: 'IDENTITY',
        fileName: 'pan.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1200,
        storageKey: `test/rbac-conf-${suffix}.pdf`,
        checksumSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        isConfidential: true,
        uploadedByUserId: hrUserId,
      },
    });
    cleanupDocIds.push(confDoc.id);

    await request(app.getHttpServer())
      .get(`/api/v1/documents/${confDoc.id}/download-url`)
      .set('Cookie', financeCookie)
      .expect(403);

    // Payroll finalization policy separation (financeCanFinalizePayroll defaults to false)
    const runPeriod = { year: 2030, month: 4 };
    cleanupRunPeriods.push(runPeriod);
    await prisma.payrollRun.deleteMany({ where: runPeriod });

    const runRes = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ ...runPeriod, notes: 'RBAC Finance separation test' })
      .expect(201);
    const runId = runRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Cookie', financeCookie)
      .expect(201);

    // Finance blocked from approving/finalizing
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/approve`)
      .set('Cookie', financeCookie)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/approve`)
      .set('Cookie', hrCookie)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Cookie', financeCookie)
      .expect(403);

    // HR Admin finalizes, then Finance marks as paid
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Cookie', hrCookie)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/mark-paid`)
      .set('Cookie', financeCookie)
      .send({ paymentReference: `NEFT-${suffix}` })
      .expect(201);
  });

  it('scopes Manager access strictly to reporting hierarchy and blocks payroll, salary, global configs, and external depts', async () => {
    // Manager sees team employees (WOS-0007, WOS-0008), NOT out-of-hierarchy WOS-0009
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/employees?limit=50')
      .set('Cookie', managerCookie)
      .expect(200);
    const visibleIds = listRes.body.data.map((e: any) => e.id);
    expect(visibleIds).toContain(managerEmpId);
    expect(visibleIds).toContain(employeeEmpId);
    expect(visibleIds).toContain(nehaEmpId);
    expect(visibleIds).not.toContain(adityaEmpId);
    expect(visibleIds).not.toContain(financeEmpId);

    // Manager direct access to outside employee or financial/salary data -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${adityaEmpId}`)
      .set('Cookie', managerCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/employees/${employeeEmpId}/tabs/payroll`)
      .set('Cookie', managerCookie)
      .expect(403);

    await request(app.getHttpServer()).get('/api/v1/payroll/runs').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/payroll/structures').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/reports?type=payroll').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/audit-logs').set('Cookie', managerCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/biometrics/devices').set('Cookie', managerCookie).expect(403);

    // Manager can submit hiring request ONLY for ENG dept (created as DRAFT), NOT HR dept
    await request(app.getHttpServer())
      .post('/api/v1/talent/jobs')
      .set('Cookie', managerCookie)
      .send({
        title: `Unauthorized HR Req ${suffix}`,
        departmentId: hrDeptId,
        designationId: srSweDesigId,
        location: 'Mumbai',
        description: 'Cross-dept hiring test',
        requirements: 'None',
      })
      .expect(403);

    const engReq = await request(app.getHttpServer())
      .post('/api/v1/talent/jobs')
      .set('Cookie', managerCookie)
      .send({
        title: `Backend Engineer Req ${suffix}`,
        departmentId: engDeptId,
        designationId: srSweDesigId,
        location: 'Bengaluru',
        description: 'Department hiring request by manager',
        requirements: 'TypeScript',
      })
      .expect(201);
    cleanupJobIds.push(engReq.body.data.id);
    expect(engReq.body.data.status).toBe('DRAFT');

    // Manager cannot manage global shift definitions, leave policies, company assets, or performance cycles
    await request(app.getHttpServer())
      .post('/api/v1/shifts')
      .set('Cookie', managerCookie)
      .send({ code: `MGR-${suffix}`, name: 'Illegal Shift', startTime: '09:00', endTime: '18:00' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/assets')
      .set('Cookie', managerCookie)
      .send({ assetTag: `TAG-${suffix}`, name: 'MacBook', serialNumber: `SN-${suffix}`, categoryId: engDeptId })
      .expect(403);

    // Manager CAN submit an asset request notification for team
    await request(app.getHttpServer())
      .post('/api/v1/assets/requests')
      .set('Cookie', managerCookie)
      .send({ requestType: 'ALLOCATION', details: 'Need monitor for new ENG engineer' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/performance/cycles')
      .set('Cookie', managerCookie)
      .send({
        name: `Illegal Cycle ${suffix}`,
        cycleType: 'ANNUAL',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        ratingScaleId: engDeptId,
      })
      .expect(403);
  });

  it('restricts Employee strictly to personal self-service records and blocks self-approvals & other users data', async () => {
    // Own directory result only
    const dirRes = await request(app.getHttpServer())
      .get('/api/v1/employees')
      .set('Cookie', employeeCookie)
      .expect(200);
    expect(dirRes.body.data).toHaveLength(1);
    expect(dirRes.body.data[0].id).toBe(employeeEmpId);

    // Other employee profiles, attendance, leave balances, payslips -> 403
    await request(app.getHttpServer()).get(`/api/v1/employees/${nehaEmpId}`).set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/leave/balances?year=2026&employeeId=${nehaEmpId}`).set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/payroll/payslips?employeeId=${hrEmpId}`).set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/attendance/location-history?employeeId=${nehaEmpId}`).set('Cookie', employeeCookie).expect(403);

    // Blocked administrative/company routes
    await request(app.getHttpServer()).get('/api/v1/reports?type=headcount').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/payroll/runs').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/talent/candidates').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/settings/company').set('Cookie', employeeCookie).expect(403);

    // Employee cannot approve own leave request
    const leaveTypes = await prisma.leaveType.findFirstOrThrow({ where: { code: 'CL' } });
    const reqRes = await request(app.getHttpServer())
      .post('/api/v1/leave/requests')
      .set('Cookie', employeeCookie)
      .send({
        leaveTypeId: leaveTypes.id,
        startDate: '2031-05-12',
        endDate: '2031-05-12',
        reason: 'RBAC self-approval block check',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/leave/requests/${reqRes.body.data.id}/approve`)
      .set('Cookie', employeeCookie)
      .send({ comments: 'Self approve' })
      .expect(403);

    // Clean up test leave request
    await prisma.leaveRequest.delete({ where: { id: reqRes.body.data.id } });
  });

  it('prevents self-escalation and immediately invalidates JWT sessions upon role change or deactivation', async () => {
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Cookie', hrCookie)
      .expect(200);
    const empRole = rolesRes.body.data.find((r: any) => r.code === 'EMPLOYEE');
    const mgrRole = rolesRes.body.data.find((r: any) => r.code === 'MANAGER');

    // Create isolated test user with EMPLOYEE role
    const testEmail = `session.rbac.${suffix}@workforceos.in`;
    cleanupUserEmails.push(testEmail);
    const createdUser = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', hrCookie)
      .send({
        email: testEmail,
        password: 'Password@123',
        roleId: empRole.id,
      })
      .expect(201);
    const targetUserId = createdUser.body.data.id;

    // HR Admin cannot change own role or deactivate own account
    const hrMe = await request(app.getHttpServer()).get('/api/v1/auth/me').set('Cookie', hrCookie).expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${hrMe.body.data.id}`)
      .set('Cookie', hrCookie)
      .send({ roleId: empRole.id })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${hrMe.body.data.id}`)
      .set('Cookie', hrCookie)
      .send({ status: 'INACTIVE' })
      .expect(403);

    // Log in as target user and capture initial cookies/JWT
    const targetLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password@123' })
      .expect(200);
    const staleCookies = targetLogin.headers['set-cookie'] as unknown as string[];

    await request(app.getHttpServer()).get('/api/v1/auth/me').set('Cookie', staleCookies).expect(200);

    // HR Admin promotes target user to MANAGER -> active tokenVersion increments immediately
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${targetUserId}`)
      .set('Cookie', hrCookie)
      .send({ roleId: mgrRole.id })
      .expect(200);

    // Previously issued access token MUST be rejected immediately
    await request(app.getHttpServer()).get('/api/v1/auth/me').set('Cookie', staleCookies).expect(401);

    // Log in again with updated role -> succeeds and carries MANAGER
    const freshLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password@123' })
      .expect(200);
    expect(freshLogin.body.data.user.roles).toEqual(['MANAGER']);
    const freshCookies = freshLogin.headers['set-cookie'] as unknown as string[];

    // Deactivate user -> immediate revocation + login refused
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${targetUserId}`)
      .set('Cookie', hrCookie)
      .send({ status: 'INACTIVE' })
      .expect(200);

    await request(app.getHttpServer()).get('/api/v1/auth/me').set('Cookie', freshCookies).expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password@123' })
      .expect(403);
  });
});
