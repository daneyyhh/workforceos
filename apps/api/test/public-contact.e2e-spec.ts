import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Public Contact Enquiry (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookie: string[] = [];
  let employeeCookie: string[] = [];
  const createdEnquiryIds: string[] = [];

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
  });

  afterAll(async () => {
    for (const id of createdEnquiryIds) {
      await prisma.publicContactEnquiry.deleteMany({ where: { id } }).catch(() => undefined);
    }
    await app.close();
  });

  it('validates fields, rejects honeypot and instant-bot spam, persists valid enquiries, and enforces HR Admin list access', async () => {
    // 1. Validation error on invalid payload
    await request(app.getHttpServer())
      .post('/api/v1/public/contact')
      .send({
        name: 'A',
        workEmail: 'not-an-email',
        companyName: '',
        subject: 'DEMO_REQUEST',
        message: 'short',
        submittedAfterMs: 2500,
      })
      .expect(400);

    // 2. Reject automated bot filling hidden honeypot field
    await request(app.getHttpServer())
      .post('/api/v1/public/contact')
      .send({
        name: 'Bot User',
        workEmail: 'bot@example.com',
        companyName: 'Spam Corp',
        subject: 'GENERAL_ENQUIRY',
        message: 'Automated marketing spam submission test message.',
        website: 'https://spam.example.com',
        submittedAfterMs: 3000,
      })
      .expect(400);

    // 3. Reject instant automated submission below dwell threshold
    await request(app.getHttpServer())
      .post('/api/v1/public/contact')
      .send({
        name: 'Fast Bot',
        workEmail: 'fastbot@example.com',
        companyName: 'Fast Corp',
        subject: 'DEMO_REQUEST',
        message: 'Instant bot submission under 600ms dwell threshold.',
        submittedAfterMs: 120,
      })
      .expect(400);

    // 4. Valid public enquiry submission creates persistent DB record
    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/public/contact')
      .send({
        name: 'Priya Nair',
        workEmail: 'priya.nair@acme-india.in',
        companyName: 'Acme Precision Engineering',
        subject: 'DEMO_REQUEST',
        message: 'We would like to evaluate WorkforceOS for 120 employees across attendance and payroll.',
        sourcePath: '/',
        submittedAfterMs: 4200,
      })
      .expect(201);

    const payload = createdRes.body?.data ?? createdRes.body;
    expect(payload.id).toBeTruthy();
    expect(payload.referenceCode).toMatch(/^ENQ-\d{8}-[A-F0-9]{6}$/);
    expect(payload.status).toBe('NEW');
    createdEnquiryIds.push(payload.id);

    // 5. Unauthenticated and Employee roles cannot read public enquiries list
    await request(app.getHttpServer()).get('/api/v1/public/contact').expect(401);
    await request(app.getHttpServer()).get('/api/v1/public/contact').set('Cookie', employeeCookie).expect(403);

    // 6. HR Admin can inspect persisted enquiry
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/public/contact')
      .set('Cookie', adminCookie)
      .expect(200);

    const rows = listRes.body?.data?.data ?? listRes.body?.data ?? [];
    expect(rows.some((row: { id: string }) => row.id === payload.id)).toBe(true);
  });
});
