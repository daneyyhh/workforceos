import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('WorkforceOS Talent Management E2E Suite (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let adminCookie: string[] = [];
  let hrAdminCookie: string[] = [];
  let hrExecCookie: string[] = [];
  let engMgrCookie: string[] = [];
  let employeeCookie: string[] = [];
  let engDeptId = '';
  let hrDeptId = '';
  let srSweDesigId = '';
  let managerEmpId = '';

  const suffix = Date.now();
  const createdJobIds: string[] = [];
  const createdCandidateIds: string[] = [];
  let createdEmployeeId: string | null = null;
  let createdUserId: string | null = null;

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
        transformOptions: { enableImplicitConversion: false },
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

    adminCookie = (await loginAs('admin@workforceos.in')).cookies;
    hrAdminCookie = (await loginAs('hr.admin@workforceos.in')).cookies;
    hrExecCookie = (await loginAs('hr.exec@workforceos.in')).cookies;
    const mgr = await loginAs('manager@workforceos.in');
    engMgrCookie = mgr.cookies;
    managerEmpId = mgr.body.user.employee.id;
    employeeCookie = (await loginAs('employee@workforceos.in')).cookies;

    const engDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ENG' } });
    const hrDept = await prisma.department.findUniqueOrThrow({ where: { code: 'HR' } });
    const srSwe = await prisma.designation.findUniqueOrThrow({ where: { code: 'SR_SWE' } });
    engDeptId = engDept.id;
    hrDeptId = hrDept.id;
    srSweDesigId = srSwe.id;
  });

  afterAll(async () => {
    if (createdEmployeeId) {
      await prisma.onboardingTask.deleteMany({
        where: { onboardingProcess: { employeeId: createdEmployeeId } },
      });
      await prisma.onboardingProcess.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.employmentHistory.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.employeeSalaryAssignment.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.employeeShiftAssignment.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.leaveBalance.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.employee.deleteMany({ where: { id: createdEmployeeId } });
    }
    if (createdUserId) {
      await prisma.notificationPreference.deleteMany({ where: { userId: createdUserId } });
      await prisma.userRole.deleteMany({ where: { userId: createdUserId } });
      await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
    for (const cid of createdCandidateIds) {
      await prisma.candidate.deleteMany({ where: { id: cid } });
    }
    for (const jid of createdJobIds) {
      await prisma.jobOpening.deleteMany({ where: { id: jid } });
    }
    await app.close();
  });

  it('executes complete Talent lifecycle with persistence, duplicate guards, and RBAC checks', async () => {
    // 1. RBAC: Employee cannot read talent dashboard, candidates, or interviews
    await request(app.getHttpServer()).get('/api/v1/talent/dashboard').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/talent/candidates').set('Cookie', employeeCookie).expect(403);
    await request(app.getHttpServer()).get('/api/v1/talent/interviews').set('Cookie', employeeCookie).expect(403);

    // 2. Create primary Job Opening (ENG) and secondary HR Job Opening (for assignment + dept-scope test)
    const job1Res = await request(app.getHttpServer())
      .post('/api/v1/talent/jobs')
      .set('Cookie', hrAdminCookie)
      .send({
        code: `JOB-T1-${suffix}`,
        title: 'Principal Platform Engineer',
        departmentId: engDeptId,
        designationId: srSweDesigId,
        employmentType: 'FULL_TIME',
        openPositions: 2,
        location: 'Bengaluru (Hybrid)',
        salaryRangeMin: '2000000',
        salaryRangeMax: '3000000',
        qualifications: 'B.Tech CS',
        skills: ['TypeScript', 'NestJS', 'PostgreSQL'],
        experienceMinYrs: '5',
        experienceMaxYrs: '9',
        applicationDeadline: '2027-06-30',
        description: 'Architect enterprise talent & payroll services.',
        requirements: 'Strong TypeScript and PostgreSQL fundamentals.',
      })
      .expect(201);
    const job1Id = job1Res.body.data.id;
    createdJobIds.push(job1Id);

    const hrJobRes = await request(app.getHttpServer())
      .post('/api/v1/talent/jobs')
      .set('Cookie', hrAdminCookie)
      .send({
        code: `JOB-HR-${suffix}`,
        title: 'People Operations Partner',
        departmentId: hrDeptId,
        designationId: srSweDesigId,
        employmentType: 'FULL_TIME',
        openPositions: 1,
        location: 'Mumbai',
        description: 'Own employee experience programs.',
        requirements: '3+ years in HR operations.',
      })
      .expect(201);
    const hrJobId = hrJobRes.body.data.id;
    createdJobIds.push(hrJobId);

    // Edit job opening
    const updatedJobRes = await request(app.getHttpServer())
      .patch(`/api/v1/talent/jobs/${job1Id}`)
      .set('Cookie', hrAdminCookie)
      .send({ openPositions: 3, location: 'Bengaluru HQ' })
      .expect(200);
    expect(updatedJobRes.body.data.openPositions).toBe(3);
    expect(updatedJobRes.body.data.location).toBe('Bengaluru HQ');

    // Department manager can view ENG job, but is blocked from HR job
    await request(app.getHttpServer()).get(`/api/v1/talent/jobs/${job1Id}`).set('Cookie', engMgrCookie).expect(200);
    await request(app.getHttpServer()).get(`/api/v1/talent/jobs/${hrJobId}`).set('Cookie', engMgrCookie).expect(403);

    // 3. Register candidate (and verify duplicate email prevention)
    const candEmail = `asha.menon.${suffix}@example.in`;
    const candRes = await request(app.getHttpServer())
      .post('/api/v1/talent/candidates')
      .set('Cookie', hrExecCookie)
      .send({
        jobOpeningId: job1Id,
        firstName: 'Asha',
        lastName: 'Menon',
        email: candEmail,
        phone: '+91 98111 22334',
        location: 'Bengaluru',
        currentCompany: 'CloudScale India',
        totalExperienceYrs: '6.5',
        qualifications: 'M.Tech Software Systems',
        skills: ['TypeScript', 'PostgreSQL'],
        expectedCtc: '2500000',
        noticePeriodDays: 30,
        source: 'Referral',
      })
      .expect(201);
    const candId = candRes.body.data.id;
    createdCandidateIds.push(candId);
    expect(candRes.body.data.hasResume).toBe(false);

    await request(app.getHttpServer())
      .post('/api/v1/talent/candidates')
      .set('Cookie', hrExecCookie)
      .send({
        jobOpeningId: job1Id,
        firstName: 'Asha',
        lastName: 'Menon',
        email: candEmail.toUpperCase(),
        phone: '+91 98111 22334',
      })
      .expect(409);

    // 4. Resume upload security (reject spoofed PDF & HTML; accept real PDF; issue signed URL)
    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/resume`)
      .set('Cookie', hrExecCookie)
      .attach('file', Buffer.from('spoof-not-pdf'), { filename: 'fake.pdf', contentType: 'application/pdf' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/resume`)
      .set('Cookie', hrExecCookie)
      .attach('file', Buffer.from('<html>bad</html>'), { filename: 'bad.html', contentType: 'text/html' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/resume`)
      .set('Cookie', hrExecCookie)
      .attach('file', Buffer.from('%PDF-1.4\n%Resume Content\n'), {
        filename: 'Asha_Menon_CV.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const signedRes = await request(app.getHttpServer())
      .get(`/api/v1/talent/candidates/${candId}/resume-url`)
      .set('Cookie', hrExecCookie)
      .expect(200);
    expect(signedRes.body.data.url).toContain('/api/v1/documents/signed-download?token=');
    const resumeDl = await request(app.getHttpServer()).get(signedRes.body.data.url).expect(200);
    expect(resumeDl.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Protect unauthorized candidate CSV exports (Manager blocked, HR Admin allowed)
    await request(app.getHttpServer())
      .get('/api/v1/talent/candidates/export/csv')
      .set('Cookie', engMgrCookie)
      .expect(403);
    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/talent/candidates/export/csv')
      .set('Cookie', hrAdminCookie)
      .expect(200);
    expect(csvRes.text).toContain('Asha');

    // 5. Assign candidate to another job opening (and block duplicate application)
    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/applications`)
      .set('Cookie', hrAdminCookie)
      .send({ jobOpeningId: hrJobId, notes: 'Secondary opening fit check' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/applications`)
      .set('Cookie', hrAdminCookie)
      .send({ jobOpeningId: hrJobId })
      .expect(409);

    // 6. Move candidate through pipeline stages (must fail reject without reason; succeed shortlist)
    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/stage`)
      .set('Cookie', hrExecCookie)
      .send({ stage: 'REJECTED', jobOpeningId: job1Id })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/stage`)
      .set('Cookie', hrExecCookie)
      .send({ stage: 'SHORTLISTED', jobOpeningId: job1Id, notes: 'Strong system design portfolio' })
      .expect(201);

    // 7. Schedule interview, reject overlap/duplicate round, reschedule cleanly
    const interviewTime = new Date(Date.now() + 48 * 3_600_000).toISOString();
    const ivRes = await request(app.getHttpServer())
      .post('/api/v1/talent/interviews')
      .set('Cookie', hrExecCookie)
      .send({
        candidateId: candId,
        jobOpeningId: job1Id,
        roundName: 'Architecture Round',
        scheduledAt: interviewTime,
        durationMinutes: 60,
        mode: 'VIDEO',
        locationOrLink: 'https://meet.google.com/wos-arch',
        panelistEmployeeIds: [managerEmpId],
      })
      .expect(201);
    const ivId = ivRes.body.data.id;

    // Duplicate round name must fail
    await request(app.getHttpServer())
      .post('/api/v1/talent/interviews')
      .set('Cookie', hrExecCookie)
      .send({
        candidateId: candId,
        jobOpeningId: job1Id,
        roundName: 'Architecture Round',
        scheduledAt: new Date(Date.now() + 72 * 3_600_000).toISOString(),
        durationMinutes: 45,
        mode: 'VIDEO',
      })
      .expect(409);

    // Reschedule interview + 30 mins
    const newTime = new Date(Date.now() + 49 * 3_600_000).toISOString();
    const reschedRes = await request(app.getHttpServer())
      .patch(`/api/v1/talent/interviews/${ivId}`)
      .set('Cookie', hrExecCookie)
      .send({ scheduledAt: newTime })
      .expect(200);
    expect(reschedRes.body.data.rescheduledFrom).toBeTruthy();

    // 8. Submit interview feedback (ENG Manager submits feedback; duplicate blocked)
    await request(app.getHttpServer())
      .post(`/api/v1/talent/interviews/${ivId}/feedback`)
      .set('Cookie', engMgrCookie)
      .send({
        status: 'COMPLETED',
        rating: 5,
        technicalScore: 5,
        communicationScore: 5,
        cultureFitScore: 4,
        recommendation: 'STRONG_HIRE',
        comments: 'Excellent distributed systems design and clean code.',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/interviews/${ivId}/feedback`)
      .set('Cookie', engMgrCookie)
      .send({
        status: 'COMPLETED',
        rating: 4,
        recommendation: 'HIRE',
        comments: 'Duplicate submission should fail.',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/stage`)
      .set('Cookie', hrAdminCookie)
      .send({ stage: 'SELECTED', jobOpeningId: job1Id, notes: 'Selected after final interview' })
      .expect(201);

    // 9. Offer RBAC & lifecycle: Manager blocked from issuing offer (403); HR Admin succeeds + generates PDF
    await request(app.getHttpServer())
      .post('/api/v1/talent/offers')
      .set('Cookie', engMgrCookie)
      .send({
        candidateId: candId,
        jobOpeningId: job1Id,
        offeredPosition: 'Principal Platform Engineer',
        offeredAnnualCtc: '2650000',
        proposedJoiningDate: '2027-01-15',
      })
      .expect(403);

    const offerRes = await request(app.getHttpServer())
      .post('/api/v1/talent/offers')
      .set('Cookie', hrAdminCookie)
      .send({
        candidateId: candId,
        jobOpeningId: job1Id,
        offeredPosition: 'Principal Platform Engineer',
        offeredAnnualCtc: '2650000',
        proposedJoiningDate: '2027-01-15',
        expiresAt: '2027-01-05',
        status: 'SENT',
        remarks: 'Includes performance bonus',
      })
      .expect(201);
    const offerId = offerRes.body.data.id;
    expect(offerRes.body.data.offerNumber).toMatch(/^OFR-/);

    const offerPdfRes = await request(app.getHttpServer())
      .get(`/api/v1/talent/offers/${offerId}/pdf`)
      .set('Cookie', hrAdminCookie)
      .expect(200);
    expect(offerPdfRes.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 10. Accept offer
    const acceptRes = await request(app.getHttpServer())
      .patch(`/api/v1/talent/offers/${offerId}`)
      .set('Cookie', hrAdminCookie)
      .send({ status: 'ACCEPTED' })
      .expect(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');

    // 11. Convert candidate into employee (auto-generates employee ID, assigns manager, initializes onboarding + leave + salary)
    const convertRes = await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/convert`)
      .set('Cookie', hrAdminCookie)
      .send({
        joiningDate: '2027-01-15',
        workLocation: 'Bengaluru HQ',
        departmentId: engDeptId,
        designationId: srSweDesigId,
        reportingManagerId: managerEmpId,
      })
      .expect(201);
    createdEmployeeId = convertRes.body.data.id;
    createdUserId = convertRes.body.data.userId;

    // 12. Verify converted employee fields, onboarding process, salary, and stage history
    expect(convertRes.body.data.employeeCode).toMatch(/^WOS-\d{4}$/);
    expect(convertRes.body.data.firstName).toBe('Asha');
    expect(convertRes.body.data.lastName).toBe('Menon');
    expect(convertRes.body.data.departmentId).toBe(engDeptId);
    expect(convertRes.body.data.designationId).toBe(srSweDesigId);
    expect(convertRes.body.data.reportingManagerId).toBe(managerEmpId);

    const onboarding = await prisma.onboardingProcess.findUnique({
      where: { employeeId: createdEmployeeId! },
      include: { tasks: true },
    });
    expect(onboarding).toBeTruthy();
    expect(onboarding!.tasks.length).toBeGreaterThanOrEqual(5);

    const profileRes = await request(app.getHttpServer())
      .get(`/api/v1/talent/candidates/${candId}`)
      .set('Cookie', hrAdminCookie)
      .expect(200);
    expect(profileRes.body.data.stage).toBe('HIRED');
    expect(profileRes.body.data.stageHistory.length).toBeGreaterThanOrEqual(4);
    expect(profileRes.body.data.convertedEmployee.id).toBe(createdEmployeeId);
    expect(profileRes.body.data.resumeStorageKey).toBeUndefined();

    // 13. Duplicate conversion must be prevented
    await request(app.getHttpServer())
      .post(`/api/v1/talent/candidates/${candId}/convert`)
      .set('Cookie', hrAdminCookie)
      .send({
        joiningDate: '2027-01-15',
        workLocation: 'Bengaluru HQ',
      })
      .expect(400);

    // 14. Talent dashboard reflects real database counts
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/talent/dashboard')
      .set('Cookie', adminCookie)
      .expect(200);
    expect(dashRes.body.data.totalCandidates).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.data.candidatesHired).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.data.recentActivities.length).toBeGreaterThan(0);
  });
});
