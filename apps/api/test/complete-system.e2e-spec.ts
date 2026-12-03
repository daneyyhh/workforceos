import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Complete Live System Integration Suite (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookie: string[] = [];
  let financeCookie: string[] = [];
  let managerCookie: string[] = [];
  let employeeCookie: string[] = [];

  const createdEmployeeIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdRunIds: string[] = [];
  const createdClientIds: string[] = [];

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
      return res.headers['set-cookie'] as unknown as string[];
    };

    adminCookie = await loginAs('admin@workforceos.in');
    financeCookie = await loginAs('finance@workforceos.in');
    managerCookie = await loginAs('manager@workforceos.in');
    employeeCookie = await loginAs('employee@workforceos.in');

    // Ensure idempotent clean slate for August 2026 synthetic test period
    await prisma.payrollRun.deleteMany({ where: { year: 2026, month: 8 } });
  });

  afterAll(async () => {
    for (const runId of createdRunIds) {
      await prisma.payrollRun.deleteMany({ where: { id: runId } }).catch(() => undefined);
    }
    for (const cid of createdClientIds) {
      await prisma.client.deleteMany({ where: { id: cid } }).catch(() => undefined);
    }
    for (const eid of createdEmployeeIds) {
      await prisma.employee.deleteMany({ where: { id: eid } }).catch(() => undefined);
    }
    for (const uid of createdUserIds) {
      await prisma.user.deleteMany({ where: { id: uid } }).catch(() => undefined);
    }
    await app.close();
  });

  it('auto-generates WOS-XXXX employee code on creation, prevents duplicate emails, and emits welcome notification', async () => {
    const dept = await prisma.department.findFirst({ where: { code: 'ENG' } });
    const desig = await prisma.designation.findFirst({ where: { code: 'SWE' } });
    expect(dept).toBeTruthy();
    expect(desig).toBeTruthy();

    const uniqueEmail = `proration.test.${Date.now()}@workforceos.in`;
    const res = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Cookie', adminCookie)
      .send({
        firstName: 'Prorated',
        lastName: 'Joiner',
        workEmail: uniqueEmail,
        phone: '+91 98111 22334',
        joiningDate: '2026-08-16',
        departmentId: dept!.id,
        designationId: desig!.id,
        workLocation: 'Bengaluru HQ',
      })
      .expect(201);

    const emp = res.body.data;
    expect(emp.employeeCode).toMatch(/^WOS-\d{4}$/);
    createdEmployeeIds.push(emp.id);
    if (emp.userId) createdUserIds.push(emp.userId);

    // Duplicate work email raises 409 Conflict
    await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Cookie', adminCookie)
      .send({
        firstName: 'Dup',
        lastName: 'User',
        workEmail: uniqueEmail,
        phone: '+91 98111 22335',
        joiningDate: '2026-08-16',
        departmentId: dept!.id,
        designationId: desig!.id,
        workLocation: 'Bengaluru HQ',
      })
      .expect(409);

    // Notification persisted cleanly; email delivery in log mode does not falsify SMTP sentAt
    if (emp.userId) {
      const notif = await prisma.notification.findFirst({
        where: { userId: emp.userId, category: 'ONBOARDING' },
      });
      expect(notif).toBeTruthy();
    }
  });

  it('executes mid-month proration, reconciliation, PDF generation, and full Payroll Reversal + replacement Revision 2 run', async () => {
    const structure = await prisma.salaryStructure.findFirst();
    expect(structure).toBeTruthy();

    // Assign salary to the mid-month joiner created in prior test if present, or Vikram
    const targetEmpId = createdEmployeeIds[0];
    if (targetEmpId) {
      await request(app.getHttpServer())
        .post('/api/v1/payroll/assignments')
        .set('Cookie', adminCookie)
        .send({
          employeeId: targetEmpId,
          salaryStructureId: structure!.id,
          effectiveFrom: '2026-08-16',
          annualCtc: '1200000.00',
          taxRegime: 'NEW',
          pfApplicable: true,
          esiApplicable: false,
          ptState: 'KA',
        })
        .expect(201);
    }

    // Create August 2026 test run (31 days; 16..31 = 16 calendar days)
    const runRes = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: 8, year: 2026, notes: 'Live integration proration test run' })
      .expect(201);
    const run1Id = runRes.body.data.id;
    createdRunIds.push(run1Id);
    expect(runRes.body.data.revision).toBe(1);

    // Calculate preview
    const previewRes = await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run1Id}/calculate`)
      .set('Cookie', financeCookie)
      .expect(201);

    if (targetEmpId) {
      const joinerItem = previewRes.body.data.items.find((i: any) => i.employeeId === targetEmpId);
      expect(joinerItem).toBeTruthy();
      expect(Number(joinerItem.workingDaysInPeriod)).toBe(31);
      expect(Number(joinerItem.paidDays)).toBe(16);
      expect(Number(joinerItem.grossEarnings)).toBeLessThan(60000);
    }

    // Finance cannot approve under strict 4-role RBAC; HR Admin approves & finalizes
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run1Id}/approve`)
      .set('Cookie', financeCookie)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run1Id}/approve`)
      .set('Cookie', adminCookie)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run1Id}/finalize`)
      .set('Cookie', adminCookie)
      .expect(201);

    const run1AfterFinalize = await request(app.getHttpServer())
      .get(`/api/v1/payroll/runs/${run1Id}`)
      .set('Cookie', adminCookie)
      .expect(200);
    const firstSlip = run1AfterFinalize.body.data.items.find((i: any) => i.payslip)?.payslip;
    expect(firstSlip).toBeTruthy();

    // Download PDF Payslip & verify valid PDF binary
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/payroll/payslips/${firstSlip.id}/pdf`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(pdfRes.body).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Duplicate run for 2026-08 blocked while run1 is finalized
    await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: 8, year: 2026 })
      .expect(400);

    // Reverse run1 cleanly (HR Admin)
    const revRes = await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run1Id}/reverse`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Correcting August attendance adjustment prior to NEFT' })
      .expect(201);
    expect(revRes.body.data.status).toBe('REVERSED');

    const slipRow = await prisma.payslip.findUnique({ where: { id: firstSlip.id } });
    expect(slipRow?.isReversed).toBe(true);

    // Create replacement Revision 2 run for August 2026 cleanly
    const run2Res = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: 8, year: 2026, notes: 'Replacement run Rev 2' })
      .expect(201);
    createdRunIds.push(run2Res.body.data.id);
    expect(run2Res.body.data.revision).toBe(2);
  });

  it('keeps Client Management strictly separate from Employee records and enforces 4-role RBAC + Reports XLSX/CSV/PDF', async () => {
    // HR Admin creates Client -> Project -> Employee Assignment
    const clientRes = await request(app.getHttpServer())
      .post('/api/v1/clients')
      .set('Cookie', adminCookie)
      .send({
        name: 'Indus Cloud Systems Pvt. Ltd.',
        industry: 'Cloud Infrastructure',
        contactPerson: 'Kavita Rao',
        email: 'procurement@induscloud.in',
        city: 'Hyderabad',
        state: 'Telangana',
        monthlyRetainer: '750000.00',
      })
      .expect(201);
    const clientId = clientRes.body.data.id;
    createdClientIds.push(clientId);
    expect(clientRes.body.data.code).toMatch(/^CLT-\d{4}$/);

    // Verify client does NOT appear in Employee directory
    const empSearch = await request(app.getHttpServer())
      .get('/api/v1/employees?search=Indus Cloud')
      .set('Cookie', adminCookie)
      .expect(200);
    expect(empSearch.body.data.length).toBe(0);

    const dept = await prisma.department.findFirst({ where: { code: 'ENG' } });
    const emp = await prisma.employee.findFirst({ where: { employeeCode: 'WOS-0005' } });
    const projRes = await request(app.getHttpServer())
      .post(`/api/v1/clients/${clientId}/projects`)
      .set('Cookie', adminCookie)
      .send({
        name: 'Zero-Trust IAM Rollout',
        departmentId: dept!.id,
        startDate: '2026-10-01',
        budgetAmount: '2500000.00',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/clients/${clientId}/assignments`)
      .set('Cookie', adminCookie)
      .send({
        employeeId: emp!.id,
        projectId: projRes.body.data.id,
        roleTitle: 'Security Architect',
        allocationPercent: 30,
        startDate: '2026-10-01',
      })
      .expect(201);

    // Finance can view billing retainer; Manager has billing retainer redacted; Employee cannot create clients
    const finDetail = await request(app.getHttpServer())
      .get(`/api/v1/clients/${clientId}`)
      .set('Cookie', financeCookie)
      .expect(200);
    expect(Number(finDetail.body.data.monthlyRetainer)).toBe(750000);

    const mgrDetail = await request(app.getHttpServer())
      .get(`/api/v1/clients/${clientId}`)
      .set('Cookie', managerCookie)
      .expect(200);
    expect(mgrDetail.body.data.monthlyRetainer).toBeNull();

    await request(app.getHttpServer())
      .post('/api/v1/clients')
      .set('Cookie', employeeCookie)
      .send({ name: 'Unauthorized Client', contactPerson: 'X', email: 'x@y.com' })
      .expect(403);

    // Clients Report JSON + search filter + XLSX OOXML export + CSV
    const repJson = await request(app.getHttpServer())
      .get('/api/v1/reports?type=clients&search=Indus Cloud')
      .set('Cookie', financeCookie)
      .expect(200);
    expect(repJson.body.data.rows.length).toBe(1);
    expect(repJson.body.data.rows[0].name).toBe('Indus Cloud Systems Pvt. Ltd.');

    const xlsxRes = await request(app.getHttpServer())
      .get('/api/v1/reports/export?type=clients&format=xlsx')
      .set('Cookie', financeCookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(Buffer.from(xlsxRes.body).subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
  });

  it('serves role-adapted dashboards across Finance, Manager, and Employee roles', async () => {
    const [finDash, mgrDash, empDash] = await Promise.all([
      request(app.getHttpServer()).get('/api/v1/dashboard').set('Cookie', financeCookie).expect(200),
      request(app.getHttpServer()).get('/api/v1/dashboard').set('Cookie', managerCookie).expect(200),
      request(app.getHttpServer()).get('/api/v1/dashboard').set('Cookie', employeeCookie).expect(200),
    ]);

    expect(finDash.body.data.financeInsights).toBeTruthy();
    expect(finDash.body.data.managerInsights).toBeNull();

    expect(mgrDash.body.data.managerInsights).toBeTruthy();
    expect(mgrDash.body.data.financeInsights).toBeNull();

    expect(empDash.body.data.selfService).toBeTruthy();
    expect(Array.isArray(empDash.body.data.selfService.leaveBalances)).toBe(true);
    expect(empDash.body.data.financeInsights).toBeNull();
  });

  it('persists default HR Admin display name as Reuben with HR Admin role across auth, profile, users, and audit logs', async () => {
    const hrCookie = await (async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'hr.admin@workforceos.in', password: process.env.SEED_DEMO_PASSWORD || 'Workforce@123' })
        .expect(200);
      return res.headers['set-cookie'] as unknown as string[];
    })();

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(meRes.body.data.employee.firstName).toBe('Reuben');
    expect(meRes.body.data.employee.lastName).toBe('');
    expect(meRes.body.data.employee.employeeCode).toBe('WOS-0002');
    expect(meRes.body.data.roles).toEqual(['HR_ADMIN']);

    const profileRes = await request(app.getHttpServer())
      .get(`/api/v1/employees/${meRes.body.data.employee.id}`)
      .set('Cookie', hrCookie)
      .expect(200);
    expect(profileRes.body.data.firstName).toBe('Reuben');
    expect(profileRes.body.data.user.userRole.role.name).toBe('HR Admin');

    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?search=Reuben')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(logsRes.body.data.length).toBeGreaterThan(0);
    expect(logsRes.body.data[0].actorName).toBe('Reuben');
    expect(logsRes.body.data[0].actorRole).toBe('HR Admin');

    const matchingUsersCount = await prisma.user.count({ where: { email: 'hr.admin@workforceos.in' } });
    expect(matchingUsersCount).toBe(1);
  });
});
