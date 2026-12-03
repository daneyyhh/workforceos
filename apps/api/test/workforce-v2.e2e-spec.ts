import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS V2.0 Advanced Workforce API E2E Suite', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let hrCookie: string[] = [];
  let financeCookie: string[] = [];
  let managerCookie: string[] = [];
  let employeeCookie: string[] = [];

  let hrEmpId = '';
  let empId = '';
  let nehaEmpId = '';

  const testRunYear = 2029;
  const testRunMonth = 6;
  const secondRunYear = 2029;
  const secondRunMonth = 7;

  const createdIds = {
    deviceId: '',
    officeId: '',
    anomalyIds: [] as string[],
    otRequestIds: [] as string[],
    payrollRunIds: [] as string[],
    availabilityIds: [] as string[],
  };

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
    hrEmpId = hr.body.user.employee.id;
    financeCookie = fin.cookies;
    managerCookie = mgr.cookies;
    employeeCookie = emp.cookies;
    empId = emp.body.user.employee.id;

    const neha = await prisma.employee.findFirst({
      where: { employeeCode: 'WOS-0008' },
      select: { id: true },
    });
    nehaEmpId = neha?.id ?? empId;
  });

  afterAll(async () => {
    // Cleanup synthetic records created during E2E
    for (const runId of createdIds.payrollRunIds) {
      await prisma.overtimeRecord.deleteMany({ where: { paidPayrollRunId: runId } });
      await prisma.payrollRun.deleteMany({ where: { id: runId } });
    }
    if (createdIds.otRequestIds.length > 0) {
      await prisma.overtimeRecord.deleteMany({
        where: { overtimeRequestId: { in: createdIds.otRequestIds } },
      });
      await prisma.overtimeRequest.deleteMany({
        where: { id: { in: createdIds.otRequestIds } },
      });
    }
    if (createdIds.anomalyIds.length > 0) {
      await prisma.attendanceAnomaly.deleteMany({ where: { id: { in: createdIds.anomalyIds } } });
    }
    if (createdIds.availabilityIds.length > 0) {
      await prisma.employeeAvailability.deleteMany({
        where: { id: { in: createdIds.availabilityIds } },
      });
    }
    if (createdIds.deviceId) {
      await prisma.attendanceEvent.deleteMany({
        where: { biometricDeviceId: createdIds.deviceId },
      });
      await prisma.biometricDevice.deleteMany({ where: { id: createdIds.deviceId } });
    }
    if (createdIds.officeId) {
      await prisma.officeLocation.deleteMany({ where: { id: createdIds.officeId } });
    }
    await app.close();
  });

  it('enforces geolocation privacy & RBAC isolation across employees', async () => {
    // Plain employee cannot access another employee's coordinates
    await request(app.getHttpServer())
      .get(`/api/v1/attendance/location-history?employeeId=${hrEmpId}`)
      .set('Cookie', employeeCookie)
      .expect(403);

    // Plain employee cannot register biometric hardware
    await request(app.getHttpServer())
      .post('/api/v1/biometrics/devices')
      .set('Cookie', employeeCookie)
      .send({ name: 'Unauthorized Device', provider: 'GENERIC_API' })
      .expect(403);
  });

  it('rejects unconsented GPS coordinates and flags out-of-geofence punches for HR review', async () => {
    // Unconsented coordinates must be rejected
    await request(app.getHttpServer())
      .post('/api/v1/attendance/location-check-in')
      .set('Cookie', employeeCookie)
      .send({
        attendanceMode: 'OFFICE',
        latitude: 12.9719,
        longitude: 77.6412,
        consentGranted: false,
      })
      .expect(400);

    // Clean any attendance for WOS-0008 today so check-in test is deterministic
    const nehaLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'neha.verma@workforceos.in',
        password: process.env.SEED_DEMO_PASSWORD || 'Workforce@123',
      })
      .expect(200);
    const nehaCookie = nehaLogin.headers['set-cookie'] as unknown as string[];

    const todayStr = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    await prisma.attendanceRecord.deleteMany({
      where: { employeeId: nehaEmpId, attendanceDate: todayDate },
    });

    // Outside HQ 150m perimeter with consent and reason -> flagged OUTSIDE_GEOFENCE + creates Anomaly
    const checkInRes = await request(app.getHttpServer())
      .post('/api/v1/attendance/location-check-in')
      .set('Cookie', nehaCookie)
      .send({
        attendanceMode: 'OFFICE',
        latitude: 12.985,
        longitude: 77.655,
        consentGranted: true,
        reasonNote: 'Attending external workshop near Whitefield corridor',
      })
      .expect(201);

    expect(checkInRes.body.data.verification.verificationStatus).toBe('OUTSIDE_GEOFENCE');

    const anomaliesRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/anomalies?employeeId=${nehaEmpId}&status=OPEN`)
      .set('Cookie', hrCookie)
      .expect(200);
    expect(anomaliesRes.body.data.length).toBeGreaterThanOrEqual(1);
    const anomalyId = anomaliesRes.body.data[0].id;
    createdIds.anomalyIds.push(anomalyId);

    const reviewRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/anomalies/${anomalyId}/review`)
      .set('Cookie', hrCookie)
      .send({ decisionStatus: 'RESOLVED', notes: 'Verified workshop attendance with team lead' })
      .expect(201);
    expect(reviewRes.body.data.status).toBe('RESOLVED');

    // Cleanup today's synthetic check-in for WOS-0008
    await prisma.attendanceRecord.deleteMany({
      where: { employeeId: nehaEmpId, attendanceDate: todayDate },
    });
  });

  it('masks biometric credentials, ingests punches, and blocks duplicate replays', async () => {
    const devRes = await request(app.getHttpServer())
      .post('/api/v1/biometrics/devices')
      .set('Cookie', hrCookie)
      .send({
        name: 'E2E Test Biometric Terminal',
        provider: 'GENERIC_API',
        endpointUrl: 'fixture://generic/e2e',
        credentials: { apiKey: 'super-secret-e2e-token' },
      })
      .expect(201);

    createdIds.deviceId = devRes.body.data.id;
    expect(devRes.body.data.hasCredentials).toBe(true);
    expect(devRes.body.data.encryptedCredentials).toBeUndefined();

    // Map WOS-0007 (employee@workforceos.in) to pin E2E-7007
    await request(app.getHttpServer())
      .post(`/api/v1/biometrics/devices/${createdIds.deviceId}/mappings`)
      .set('Cookie', hrCookie)
      .send({ employeeId: empId, deviceUserId: 'E2E-7007' })
      .expect(201);

    const targetDate = '2028-11-15';
    const rawEvents = [
      {
        deviceUserId: 'E2E-7007',
        timestamp: `${targetDate} 09:25:00`,
        direction: 'IN',
        externalId: `E2E-EVT-${Date.now()}-1`,
      },
      {
        deviceUserId: 'E2E-7007',
        timestamp: `${targetDate} 18:35:00`,
        direction: 'OUT',
        externalId: `E2E-EVT-${Date.now()}-2`,
      },
    ];

    const firstSync = await request(app.getHttpServer())
      .post(`/api/v1/biometrics/devices/${createdIds.deviceId}/sync`)
      .set('Cookie', hrCookie)
      .send({ rawEvents })
      .expect(201);
    expect(firstSync.body.data.ingestedCount).toBe(2);
    expect(firstSync.body.data.duplicateCount).toBe(0);

    // Replay same batch -> must skip all as duplicates
    const replaySync = await request(app.getHttpServer())
      .post(`/api/v1/biometrics/devices/${createdIds.deviceId}/sync`)
      .set('Cookie', hrCookie)
      .send({ rawEvents })
      .expect(201);
    expect(replaySync.body.data.ingestedCount).toBe(0);
    expect(replaySync.body.data.duplicateCount).toBe(2);

    await prisma.attendanceRecord.deleteMany({
      where: { employeeId: empId, attendanceDate: new Date(`${targetDate}T00:00:00.000Z`) },
    });
  });

  it('rejects shift bulk assignment conflicts when employee is marked unavailable or on leave', async () => {
    const leaveTypes = await prisma.leaveType.findFirst();
    const shiftsRes = await request(app.getHttpServer())
      .get('/api/v1/shifts')
      .set('Cookie', hrCookie)
      .expect(200);
    const shiftId = shiftsRes.body.data[0].id;

    // Seed temporary approved leave on 2029-09-10 for nehaEmpId
    const leaveDate = new Date('2029-09-10T00:00:00.000Z');
    const leave = await prisma.leaveRequest.create({
      data: {
        employeeId: nehaEmpId,
        leaveTypeId: leaveTypes!.id,
        startDate: leaveDate,
        endDate: leaveDate,
        totalDays: '1.0',
        reason: 'E2E conflict check test',
        status: 'APPROVED',
      },
    });

    await request(app.getHttpServer())
      .post('/api/v1/shifts/bulk-assign')
      .set('Cookie', hrCookie)
      .send({
        shiftId,
        employeeIds: [nehaEmpId],
        effectiveFrom: '2029-09-09',
        effectiveTo: '2029-09-12',
        overrideConflicts: false,
      })
      .expect(409);

    await prisma.leaveRequest.delete({ where: { id: leave.id } });
  });

  it('links dual-approved overtime to payroll preview and locks records after finalization', async () => {
    // Cleanup prior test runs
    await prisma.payrollRun.deleteMany({ where: { year: testRunYear, month: testRunMonth } });
    await prisma.payrollRun.deleteMany({ where: { year: secondRunYear, month: secondRunMonth } });

    // Employee submits 120m WEEKEND overtime (2.00x multiplier -> 2.67 effectivePayHours at 1.5x base)
    const otCreate = await request(app.getHttpServer())
      .post('/api/v1/overtime/requests')
      .set('Cookie', employeeCookie)
      .send({
        workDate: '2029-06-16',
        startTime: '10:00',
        endTime: '12:00',
        category: 'WEEKEND',
        reason: 'E2E database maintenance window',
      })
      .expect(201);
    const otId = otCreate.body.data.id;
    createdIds.otRequestIds.push(otId);
    expect(otCreate.body.data.status).toBe('PENDING_MANAGER');

    // Manager approves -> moves to PENDING_HR
    const mgrApprove = await request(app.getHttpServer())
      .post(`/api/v1/overtime/requests/${otId}/manager-approve`)
      .set('Cookie', managerCookie)
      .send({ comments: 'Verified weekend release support' })
      .expect(201);
    expect(mgrApprove.body.data.status).toBe('PENDING_HR');

    // HR approves -> APPROVED + OvertimeRecord (isPaid: false)
    const hrApprove = await request(app.getHttpServer())
      .post(`/api/v1/overtime/requests/${otId}/hr-approve`)
      .set('Cookie', hrCookie)
      .send({ comments: 'Approved for June 2029 payroll' })
      .expect(201);
    expect(hrApprove.body.data.status).toBe('APPROVED');
    expect(hrApprove.body.data.overtimeRecord.isPaid).toBe(false);
    expect(hrApprove.body.data.overtimeRecord.effectivePayHours).toBe('2.67');

    // Create & preview June 2029 Payroll Run
    const runRes = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: testRunMonth, year: testRunYear, notes: 'OT E2E Run' })
      .expect(201);
    const runId = runRes.body.data.id;
    createdIds.payrollRunIds.push(runId);

    const preview = await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Cookie', financeCookie)
      .expect(201);

    const empItem = preview.body.data.items.find((i: any) => i.employeeId === empId);
    expect(empItem).toBeDefined();
    expect(Number(empItem.overtimeHours)).toBeGreaterThanOrEqual(2.67);

    // HR Admin Approves & Finalizes -> locks OvertimeRecord as isPaid: true
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/approve`)
      .set('Cookie', hrCookie)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Cookie', hrCookie)
      .expect(201);

    const paidRec = await prisma.overtimeRecord.findUnique({
      where: { overtimeRequestId: otId },
    });
    expect(paidRec?.isPaid).toBe(true);
    expect(paidRec?.paidPayrollRunId).toBe(runId);

    // Next month run overlaps zero unpaid OT records from June and does not double pay
    const run2Res = await request(app.getHttpServer())
      .post('/api/v1/payroll/runs')
      .set('Cookie', financeCookie)
      .send({ month: secondRunMonth, year: secondRunYear })
      .expect(201);
    createdIds.payrollRunIds.push(run2Res.body.data.id);

    const preview2 = await request(app.getHttpServer())
      .post(`/api/v1/payroll/runs/${run2Res.body.data.id}/calculate`)
      .set('Cookie', financeCookie)
      .expect(201);
    const empItem2 = preview2.body.data.items.find((i: any) => i.employeeId === empId);
    expect(Number(empItem2.overtimeHours)).toBe(0);
  });

  it('exposes Workforce Dashboard, Manager Portal, Availability & Shift Calendar endpoints', async () => {
    const dash = await request(app.getHttpServer())
      .get('/api/v1/workforce/dashboard')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(dash.body.data.summary).toBeDefined();
    expect(dash.body.data.biometrics.totalDevices).toBeGreaterThanOrEqual(2);

    const mgrPortal = await request(app.getHttpServer())
      .get('/api/v1/workforce/manager-portal')
      .set('Cookie', managerCookie)
      .expect(200);
    expect(mgrPortal.body.data.teamCount).toBeGreaterThan(0);

    const cal = await request(app.getHttpServer())
      .get('/api/v1/shifts/calendar')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(cal.body.data.days).toHaveLength(7);

    const avCreate = await request(app.getHttpServer())
      .post('/api/v1/workforce/availability')
      .set('Cookie', employeeCookie)
      .send({
        availabilityType: 'PREFERRED',
        dayOfWeek: 3,
        preferredStartTime: '10:00',
        preferredEndTime: '19:00',
        reason: 'Prefer flexible start on Wednesdays',
      })
      .expect(201);
    createdIds.availabilityIds.push(avCreate.body.data.id);
  });
});
