import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { CandidateStage, InterviewStatus, JobOpeningStatus, OfferStatus, PermissionScope } from '@prisma/client';
import { StorageService } from '../../common/storage/storage.service';
import { AuthUserContext } from '../../common/security/rbac';
import { CandidatesService } from '../candidates/candidates.module';
import { InterviewsService } from '../interviews/interviews.module';
import { RecruitmentService } from '../recruitment/recruitment.module';

function makeActor(overrides: Partial<AuthUserContext> = {}): AuthUserContext {
  return {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'hr@workforceos.in',
    employeeId: '22222222-2222-4222-8222-222222222222',
    departmentId: '33333333-3333-4333-8333-333333333333',
    teamId: null,
    roles: ['HR_ADMIN'],
    permissions: {
      'recruitment:CREATE': PermissionScope.ALL,
      'recruitment:READ': PermissionScope.ALL,
      'recruitment:UPDATE': PermissionScope.ALL,
      'recruitment:DELETE': PermissionScope.ALL,
      'candidates:CREATE': PermissionScope.ALL,
      'candidates:READ': PermissionScope.ALL,
      'candidates:UPDATE': PermissionScope.ALL,
      'candidates:APPROVE': PermissionScope.ALL,
      'interviews:CREATE': PermissionScope.ALL,
      'interviews:READ': PermissionScope.ALL,
      'interviews:UPDATE': PermissionScope.ALL,
    },
    ...overrides,
  };
}

describe('Talent Management Unit Rules', () => {
  it('validates salary and experience ranges when creating job openings', async () => {
    const prisma: any = { department: { findFirst: jest.fn() }, designation: { findFirst: jest.fn() } };
    const auditLogs: any = { log: jest.fn() };
    const svc = new RecruitmentService(prisma, auditLogs);

    await expect(
      svc.createJob(
        {
          title: 'Backend Engineer',
          departmentId: '33333333-3333-4333-8333-333333333333',
          designationId: '44444444-4444-4444-8444-444444444444',
          employmentType: 'FULL_TIME',
          openPositions: 1,
          location: 'Bengaluru',
          salaryRangeMin: '2000000',
          salaryRangeMax: '1500000',
          description: 'Build APIs',
          requirements: 'NodeJS',
        },
        makeActor(),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents cross-department access for DEPARTMENT-scoped managers on job openings', async () => {
    const prisma: any = {
      jobOpening: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'job-1',
          departmentId: 'other-dept-id',
          code: 'JOB-1',
          status: JobOpeningStatus.OPEN,
        }),
      },
    };
    const svc = new RecruitmentService(prisma, { log: jest.fn() } as any);
    const mgr = makeActor({
      roles: ['MANAGER'],
      permissions: { 'recruitment:READ': PermissionScope.DEPARTMENT },
    });

    await expect(svc.findOneJob('job-1', mgr)).rejects.toThrow(ForbiddenException);
  });

  it('prevents duplicate candidate email registration and requires rejection reason when rejecting', async () => {
    const prisma: any = {
      jobOpening: { findFirst: jest.fn().mockResolvedValue({ id: 'job-1', status: JobOpeningStatus.OPEN }) },
      candidate: {
        findUnique: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'dup@example.in' }),
      },
    };
    const storage = new StorageService();
    const svc = new CandidatesService(
      prisma,
      storage,
      { log: jest.fn() } as any,
      { generateOfferPdf: jest.fn() } as any,
      { notify: jest.fn() } as any,
    );

    await expect(
      svc.create(
        {
          jobOpeningId: 'job-1',
          firstName: 'Test',
          lastName: 'User',
          email: 'DUP@EXAMPLE.IN',
          phone: '+91 98765 43210',
        },
        makeActor(),
      ),
    ).rejects.toThrow(ConflictException);

    prisma.candidate.findUnique = jest.fn().mockResolvedValue({
      id: 'cand-1',
      jobOpeningId: 'job-1',
      stage: CandidateStage.SCREENING,
      convertedEmployee: null,
      jobOpening: { departmentId: '33333333-3333-4333-8333-333333333333' },
      applications: [],
    });

    await expect(
      svc.updateStage('cand-1', { stage: CandidateStage.REJECTED }, makeActor()),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate conversion to employee and expired offer acceptance', async () => {
    const prisma: any = {
      candidate: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'cand-1',
          convertedEmployee: { id: 'emp-1', employeeCode: 'WOS-0099' },
          jobOpening: { departmentId: '33333333-3333-4333-8333-333333333333' },
          applications: [],
          offers: [],
        }),
      },
      offer: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'offer-1',
          status: OfferStatus.SENT,
          expiresAt: new Date('2020-01-01'),
          candidate: { id: 'cand-1', stage: CandidateStage.OFFERED },
          jobOpening: { departmentId: '33333333-3333-4333-8333-333333333333' },
        }),
      },
    };
    const svc = new CandidatesService(
      prisma,
      new StorageService(),
      { log: jest.fn() } as any,
      { generateOfferPdf: jest.fn() } as any,
      { notify: jest.fn() } as any,
    );

    await expect(
      svc.convertToEmployee(
        'cand-1',
        { joiningDate: '2026-12-15', workLocation: 'Bengaluru HQ' },
        makeActor(),
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.updateOfferStatus('offer-1', { status: OfferStatus.ACCEPTED }, makeActor()),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents duplicate feedback submission and feedback on cancelled interviews', async () => {
    const prisma: any = {
      interview: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'iv-1',
            status: InterviewStatus.CANCELLED,
            jobOpening: { departmentId: '33333333-3333-4333-8333-333333333333' },
            panelists: [],
            feedbacks: [],
          })
          .mockResolvedValueOnce({
            id: 'iv-2',
            status: InterviewStatus.SCHEDULED,
            jobOpening: { departmentId: '33333333-3333-4333-8333-333333333333' },
            panelists: [],
            feedbacks: [{ submittedByUserId: '11111111-1111-4111-8111-111111111111' }],
          }),
      },
    };
    const svc = new InterviewsService(
      prisma,
      { log: jest.fn() } as any,
      { notify: jest.fn() } as any,
    );

    await expect(
      svc.submitFeedback('iv-1', { rating: 4, comments: 'Great' }, makeActor()),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.submitFeedback('iv-2', { rating: 4, comments: 'Duplicate' }, makeActor()),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects non-PDF/DOCX or spoofed resume uploads in StorageService', () => {
    const storage = new StorageService();
    const allowedMimes = new Set(['application/pdf']);
    const allowedExts = new Set(['.pdf']);

    expect(() =>
      storage.validateFileContent(Buffer.from('<html>evil</html>'), 'text/html', 'resume.html', {
        allowedMimeTypes: allowedMimes,
        allowedExtensions: allowedExts,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      storage.validateFileContent(Buffer.from('not-a-pdf'), 'application/pdf', 'fake.pdf', {
        allowedMimeTypes: allowedMimes,
        allowedExtensions: allowedExts,
      }),
    ).toThrow(BadRequestException);
  });
});
