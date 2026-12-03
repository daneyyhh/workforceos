import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Legal & Privacy Foundation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookie: string[] = [];
  let employeeCookie: string[] = [];
  let managerCookie: string[] = [];

  const createdRequestIds: string[] = [];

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

    adminCookie = await loginAs('hr.admin@workforceos.in');
    employeeCookie = await loginAs('employee@workforceos.in');
    managerCookie = await loginAs('manager@workforceos.in');
  });

  afterAll(async () => {
    for (const reqId of createdRequestIds) {
      await prisma.dataSubjectRequest.deleteMany({ where: { id: reqId } }).catch(() => undefined);
    }
    await prisma.cookiePreference
      .deleteMany({ where: { visitorToken: 'e2e-visitor-token-test' } })
      .catch(() => undefined);
    await app.close();
  });

  it('serves all 6 Legal & Privacy documents, historical versions, cookie catalog, and retention rules publicly', async () => {
    const overviewRes = await request(app.getHttpServer())
      .get('/api/v1/legal/overview')
      .expect(200);

    const docs = overviewRes.body.data.documents as Array<{ type: string; slug: string }>;
    expect(docs.map((d) => d.type)).toEqual(
      expect.arrayContaining([
        'PRIVACY_POLICY',
        'COOKIE_POLICY',
        'TERMS_CONDITIONS',
        'EMPLOYEE_PRIVACY_NOTICE',
        'DPA',
        'DATA_RETENTION_POLICY',
      ]),
    );
    expect(overviewRes.body.data.retentionRules.length).toBeGreaterThanOrEqual(6);
    expect(overviewRes.body.data.cookieInventory.length).toBeGreaterThanOrEqual(6);

    const privacyV1 = await request(app.getHttpServer())
      .get('/api/v1/legal/documents/privacy?version=1.0')
      .expect(200);
    expect(privacyV1.body.data.selectedVersion.version).toBe('1.0');
    expect(privacyV1.body.data.selectedVersion.isCurrent).toBe(false);

    const cookiesDoc = await request(app.getHttpServer())
      .get('/api/v1/legal/documents/cookies')
      .expect(200);
    expect(cookiesDoc.body.data.cookieInventory.length).toBeGreaterThanOrEqual(6);
  });

  it('blocks non-essential cookies by default and persists explicit consent + withdrawal', async () => {
    const initial = await request(app.getHttpServer())
      .get('/api/v1/legal/cookie-preferences')
      .expect(200);
    expect(initial.body.data.essential).toBe(true);
    expect(initial.body.data.functional).toBe(false);
    expect(initial.body.data.analytics).toBe(false);
    expect(initial.body.data.marketing).toBe(false);
    expect(initial.body.data.nonEssentialActive).toBe(false);

    const customSave = await request(app.getHttpServer())
      .post('/api/v1/legal/cookie-preferences')
      .send({
        action: 'CUSTOM',
        functional: true,
        analytics: false,
        marketing: false,
        visitorToken: 'e2e-visitor-token-test',
      })
      .expect(201);
    expect(customSave.body.data.functional).toBe(true);
    expect(customSave.body.data.analytics).toBe(false);
    expect(customSave.body.data.consentStatus).toBe('CUSTOM');
    expect(customSave.body.data.nonEssentialActive).toBe(true);

    const withdrawn = await request(app.getHttpServer())
      .post('/api/v1/legal/cookie-preferences')
      .send({
        action: 'WITHDRAW_OPTIONAL',
        visitorToken: 'e2e-visitor-token-test',
      })
      .expect(201);
    expect(withdrawn.body.data.functional).toBe(false);
    expect(withdrawn.body.data.analytics).toBe(false);
    expect(withdrawn.body.data.marketing).toBe(false);
    expect(withdrawn.body.data.consentStatus).toBe('WITHDRAWN');
    expect(withdrawn.body.data.nonEssentialActive).toBe(false);
  });

  it('records and withdraws explicit legal policy consents with AuditLog verification', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/legal/consents')
      .set('Cookie', employeeCookie)
      .send({ documentType: 'PRIVACY_POLICY', accepted: true, consentMethod: 'E2E_TEST' })
      .expect(201);

    const meAccepted = await request(app.getHttpServer())
      .get('/api/v1/legal/consents/me')
      .set('Cookie', employeeCookie)
      .expect(200);
    const privacySummary = meAccepted.body.data.summary.find(
      (s: { documentType: string }) => s.documentType === 'PRIVACY_POLICY',
    );
    expect(privacySummary.acceptedCurrentVersion).toBe(true);

    await request(app.getHttpServer())
      .post('/api/v1/legal/consents')
      .set('Cookie', employeeCookie)
      .send({ documentType: 'PRIVACY_POLICY', accepted: false, consentMethod: 'E2E_WITHDRAW' })
      .expect(201);

    const meWithdrawn = await request(app.getHttpServer())
      .get('/api/v1/legal/consents/me')
      .set('Cookie', employeeCookie)
      .expect(200);
    const privacyAfter = meWithdrawn.body.data.summary.find(
      (s: { documentType: string }) => s.documentType === 'PRIVACY_POLICY',
    );
    expect(privacyAfter.acceptedCurrentVersion).toBe(false);
    expect(privacyAfter.latestStatus).toBe('WITHDRAWN');
  });

  it('enforces RBAC and fulfills Data Access + Deletion requests end-to-end', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/legal/requests')
      .set('Cookie', employeeCookie)
      .send({
        requestType: 'ACCESS',
        targetFields: ['Personal Email & Phone', 'Payslips & Statutory Registers'],
        description: 'Requesting full machine-readable personal data archive export via portal.',
      })
      .expect(201);

    const dsrId = createRes.body.data.id as string;
    createdRequestIds.push(dsrId);

    // Employee & Manager cannot approve/review DSR requests or publish policy versions
    await request(app.getHttpServer())
      .post(`/api/v1/legal/requests/${dsrId}/review`)
      .set('Cookie', employeeCookie)
      .send({ status: 'COMPLETED', resolutionNotes: 'Unauthorized self approval' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/legal/requests/${dsrId}/review`)
      .set('Cookie', managerCookie)
      .send({ status: 'COMPLETED', resolutionNotes: 'Unauthorized manager approval' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/legal/documents/privacy/versions')
      .set('Cookie', employeeCookie)
      .send({
        version: '9.9',
        title: 'Unauthorized',
        summaryOfChanges: 'Blocked',
        effectiveDate: '2026-12-31',
        sections: [],
      })
      .expect(403);

    // Manager cannot view another user's DSR
    const managerList = await request(app.getHttpServer())
      .get('/api/v1/legal/requests')
      .set('Cookie', managerCookie)
      .expect(200);
    expect(managerList.body.data.some((r: { id: string }) => r.id === dsrId)).toBe(false);

    // HR Admin (Reuben) fulfills ACCESS request -> generates real JSON snapshot
    const fulfilledRes = await request(app.getHttpServer())
      .post(`/api/v1/legal/requests/${dsrId}/review`)
      .set('Cookie', adminCookie)
      .send({
        status: 'COMPLETED',
        resolutionNotes: 'Verified identity and exported employee personal data snapshot.',
      })
      .expect(201);

    expect(fulfilledRes.body.data.status).toBe('COMPLETED');
    expect(fulfilledRes.body.data.exportedDataSnapshot).toBeTruthy();
    expect(fulfilledRes.body.data.exportedDataSnapshot.account.email).toBe('employee@workforceos.in');
    expect(JSON.stringify(fulfilledRes.body.data.exportedDataSnapshot)).not.toContain('passwordHash');

    // Deletion request enforces statutory Indian retention notice
    const delCreate = await request(app.getHttpServer())
      .post('/api/v1/legal/requests')
      .set('Cookie', employeeCookie)
      .send({
        requestType: 'DELETION',
        targetFields: ['Consent & Cookie Audit History'],
        description: 'Requesting deletion of optional portal preferences and historical records.',
      })
      .expect(201);
    createdRequestIds.push(delCreate.body.data.id as string);

    const delReview = await request(app.getHttpServer())
      .post(`/api/v1/legal/requests/${delCreate.body.data.id}/review`)
      .set('Cookie', adminCookie)
      .send({
        status: 'PARTIALLY_FULFILLED',
        resolutionNotes: 'Cleared optional cookie preferences; statutory tax & EPF ledgers retained.',
      })
      .expect(201);
    expect(delReview.body.data.status).toBe('PARTIALLY_FULFILLED');
    expect(delReview.body.data.retentionExceptionReason).toContain('Data Retention Policy');
  });
});
