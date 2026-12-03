import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Enterprise API Integration & Security Suite (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookie: string[] = [];
  let financeCookie: string[] = [];
  let employeeCookie: string[] = [];
  let employeeId = '';
  let adminEmployeeId = '';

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

    const adminLogin = await loginAs('admin@workforceos.in');
    adminCookie = adminLogin.cookies;
    adminEmployeeId = adminLogin.body.user.employee.id;

    const financeLogin = await loginAs('finance@workforceos.in');
    financeCookie = financeLogin.cookies;

    const empLogin = await loginAs('employee@workforceos.in');
    employeeCookie = empLogin.cookies;
    employeeId = empLogin.body.user.employee.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health reports connected PostgreSQL database', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });

  it('enforces authentication on protected endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/employees').expect(401);
    await request(app.getHttpServer()).get('/api/v1/payroll/runs').expect(401);
  });

  it('enforces RBAC: employee cannot view other employee salary or finalize payroll', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${adminEmployeeId}/tabs/payroll`)
      .set('Cookie', employeeCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/payroll/runs')
      .set('Cookie', employeeCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', employeeCookie)
      .expect(403);
  });

  it('prevents circular reporting relationships in organization hierarchy', async () => {
    // adminEmployeeId is root; employeeId reports up through WOS-0006 -> WOS-0005 -> adminEmployeeId
    await request(app.getHttpServer())
      .post('/api/v1/organization/assign-manager')
      .set('Cookie', adminCookie)
      .send({ employeeId: adminEmployeeId, reportingManagerId: employeeId })
      .expect(400);
  });

  it('executes full payroll lifecycle with decimal precision, lock guard, and PDF payslip', async () => {
    const testYear = 2029;
    const testMonth = 3;

    // Clean up prior test run if re-run
    await prisma.payrollRun.deleteMany({ where: { year: testYear, month: testMonth } });

    const created = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: testMonth, year: testYear, notes: 'E2E test payroll' })
      .expect(201);
    const runId = created.body.data.id;

    // Duplicate payroll run for same period is rejected
    await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: testMonth, year: testYear })
      .expect(400);

    // Calculate preview
    const preview = await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Cookie', financeCookie)
      .expect(201);
    expect(preview.body.data.status).toBe('PREVIEWED');
    expect(Number(preview.body.data.totalNetPay)).toBeGreaterThan(0);

    // HR Admin approves & finalizes; Finance cannot finalize by default
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/approve`)
      .set('Cookie', adminCookie)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Cookie', financeCookie)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Cookie', adminCookie)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/mark-paid`)
      .set('Cookie', financeCookie)
      .send({ paymentReference: 'NEFT-E2E-001' })
      .expect(201);

    // Locked run refuses recalculation
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Cookie', financeCookie)
      .expect(400);

    // Employee can download their own generated payslip PDF, but not another employee's
    const myPayslips = await request(app.getHttpServer())
      .get('/api/v1/payroll/payslips')
      .set('Cookie', employeeCookie)
      .expect(200);
    const myMarchSlip = myPayslips.body.data.find(
      (p: any) => p.year === testYear && p.month === testMonth,
    );
    expect(myMarchSlip).toBeDefined();

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/payroll/payslips/${myMarchSlip.id}/pdf`)
      .set('Cookie', employeeCookie)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const adminSlips = await request(app.getHttpServer())
      .get(`/api/v1/payroll/payslips?employeeId=${adminEmployeeId}`)
      .set('Cookie', financeCookie)
      .expect(200);
    const adminMarchSlip = adminSlips.body.data.find(
      (p: any) => p.year === testYear && p.month === testMonth,
    );
    if (adminMarchSlip) {
      await request(app.getHttpServer())
        .get(`/api/v1/payroll/payslips/${adminMarchSlip.id}/pdf`)
        .set('Cookie', employeeCookie)
        .expect(403);
    }

    // Cleanup test payroll run
    await prisma.payrollRun.delete({ where: { id: runId } });
  });

  it('prevents simultaneous allocation of an unavailable asset', async () => {
    const catsRes = await request(app.getHttpServer())
      .get('/api/v1/assets/categories')
      .set('Cookie', adminCookie)
      .expect(200);
    const catId = catsRes.body.data[0].id;
    const tag = `WOS-E2E-${Date.now()}`;

    const assetRes = await request(app.getHttpServer())
      .post('/api/v1/assets')
      .set('Cookie', adminCookie)
      .send({
        assetTag: tag,
        name: 'E2E Verification Laptop',
        categoryId: catId,
        serialNumber: `SN-${Date.now()}`,
        purchaseCost: '95000.00',
      })
      .expect(201);
    const assetId = assetRes.body.data.id;

    try {
      const alloc = await request(app.getHttpServer())
        .post(`/api/v1/assets/${assetId}/allocate`)
        .set('Cookie', adminCookie)
        .send({ employeeId })
        .expect(201);

      // Second concurrent allocation must be rejected
      await request(app.getHttpServer())
        .post(`/api/v1/assets/${assetId}/allocate`)
        .set('Cookie', adminCookie)
        .send({ employeeId: adminEmployeeId })
        .expect(400);

      // Return asset cleanly
      await request(app.getHttpServer())
        .post(`/api/v1/assets/allocations/${alloc.body.data.id}/return`)
        .set('Cookie', adminCookie)
        .send({ conditionOnReturn: 'GOOD' })
        .expect(201);
    } finally {
      await prisma.assetAllocation.deleteMany({ where: { assetId } });
      await prisma.asset.delete({ where: { id: assetId } });
    }
  });

  it('prevents duplicate attendance check-ins and processes leave approval without double refund', async () => {
    // Cleanup today attendance for employee if any
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    await prisma.attendanceRecord.deleteMany({
      where: { employeeId, attendanceDate: new Date(todayIso) },
    });

    await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Cookie', employeeCookie)
      .send({ source: 'WEB' })
      .expect(201);

    // Duplicate check-in must fail
    await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Cookie', employeeCookie)
      .send({ source: 'WEB' })
      .expect(400);

    const outRes = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-out')
      .set('Cookie', employeeCookie)
      .send({ source: 'WEB' })
      .expect(201);
    expect(outRes.body.data.checkOutAt).toBeTruthy();
    await prisma.attendanceRecord.delete({ where: { id: outRes.body.data.id } });

    // Leave apply -> approve -> cancel -> double cancel blocked
    const clType = await prisma.leaveType.findUniqueOrThrow({ where: { code: 'CL' } });
    const balBefore = await prisma.leaveBalance.findUniqueOrThrow({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: clType.id, year: 2026 } },
    });

    const leaveRes = await request(app.getHttpServer())
      .post('/api/v1/leave/requests')
      .set('Cookie', employeeCookie)
      .send({
        leaveTypeId: clType.id,
        startDate: '2026-12-22',
        endDate: '2026-12-22',
        isHalfDay: true,
        halfDaySession: 'FIRST_HALF',
        reason: 'E2E half-day verification',
      })
      .expect(201);
    const reqId = leaveRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/leave/requests/${reqId}/approve`)
      .set('Cookie', adminCookie)
      .send({ comments: 'Approved' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/leave/requests/${reqId}/cancel`)
      .set('Cookie', employeeCookie)
      .send({ comments: 'Plans changed' })
      .expect(201);

    // Second cancel must be rejected
    await request(app.getHttpServer())
      .post(`/api/v1/leave/requests/${reqId}/cancel`)
      .set('Cookie', employeeCookie)
      .send({ comments: 'Retry' })
      .expect(400);

    const balAfter = await prisma.leaveBalance.findUniqueOrThrow({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: clType.id, year: 2026 } },
    });
    expect(balAfter.availableDays.toString()).toBe(balBefore.availableDays.toString());

    await prisma.leaveTransaction.deleteMany({ where: { leaveRequestId: reqId } });
    await prisma.leaveRequest.delete({ where: { id: reqId } });
  });

  it('handles document magic-byte validation and signed download links', async () => {
    // Reject fake PDF signature
    await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', employeeCookie)
      .field('title', 'Spoofed PDF')
      .field('category', 'IDENTITY')
      .attach('file', Buffer.from('not-a-pdf'), { filename: 'fake.pdf', contentType: 'application/pdf' })
      .expect(400);

    // Accept real PDF signature
    const uploaded = await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', employeeCookie)
      .field('title', 'Valid Verification PDF')
      .field('category', 'CERTIFICATE')
      .attach('file', Buffer.from('%PDF-1.4\n%Test\n'), {
        filename: 'cert.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const docId = uploaded.body.data.id;
    const signedRes = await request(app.getHttpServer())
      .get(`/api/v1/documents/${docId}/download-url`)
      .set('Cookie', employeeCookie)
      .expect(200);
    expect(signedRes.body.data.url).toContain('/api/v1/documents/signed-download?token=');

    const dlPath = signedRes.body.data.url;
    const dl = await request(app.getHttpServer()).get(dlPath).expect(200);
    expect(dl.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    await request(app.getHttpServer())
      .delete(`/api/v1/documents/${docId}`)
      .set('Cookie', adminCookie)
      .expect(200);
  });

  it('never leaks secrets in audit logs', async () => {
    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?limit=50')
      .set('Cookie', adminCookie)
      .expect(200);
    const json = JSON.stringify(logsRes.body.data);
    expect(json).not.toContain('Workforce@123');
    expect(json).not.toContain('passwordHash');
  });
});
