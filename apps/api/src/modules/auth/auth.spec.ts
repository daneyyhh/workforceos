import { UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { isCorsOriginAllowed, resolveCorsOrigins } from '../../common/security/cors';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('WorkforceOS Auth Remember Me & Session Persistence', () => {
  it('issues 30-day persistent cookies when rememberMe=true and browser session cookies when rememberMe=false', async () => {
    const passwordHash = await bcrypt.hash('Workforce@123', 4);
    let savedExpiresAt: Date | null = null;

    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-1',
          email: 'hr.admin@workforceos.in',
          passwordHash,
          status: UserStatus.ACTIVE,
          tokenVersion: 1,
          failedLoginAttempts: 0,
          lockedUntil: null,
          mustChangePassword: false,
          userRole: { role: { code: 'HR_ADMIN', isActive: true } },
          employee: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      refreshToken: {
        create: jest.fn().mockImplementation(({ data }: any) => {
          savedExpiresAt = data.expiresAt;
          return Promise.resolve({ id: 'rt-1' });
        }),
      },
    };
    const jwtService: any = { signAsync: jest.fn().mockResolvedValue('jwt-token') };
    const mailService: any = { sendEmail: jest.fn() };
    const auditLogs: any = { log: jest.fn() };

    const service = new AuthService(prisma, jwtService, mailService, auditLogs);
    const controller = new AuthController(service);

    const cookies: Record<string, any> = {};
    const mockRes: any = {
      cookie: (name: string, _val: string, opts: any) => {
        cookies[name] = opts;
      },
    };
    const mockReq: any = { ip: '127.0.0.1', headers: { 'user-agent': 'jest' } };

    // Persistent login (rememberMe: true)
    await controller.login(
      { email: 'hr.admin@workforceos.in', password: 'Workforce@123', rememberMe: true },
      mockReq,
      mockRes,
    );
    expect(cookies.wos_refresh_token.maxAge).toBe(30 * 24 * 60 * 60 * 1000);
    expect(savedExpiresAt!.getTime() - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);

    // Non-persistent browser session login (rememberMe: false)
    delete cookies.wos_access_token;
    delete cookies.wos_refresh_token;
    await controller.login(
      { email: 'hr.admin@workforceos.in', password: 'Workforce@123', rememberMe: false },
      mockReq,
      mockRes,
    );
    expect(cookies.wos_refresh_token.maxAge).toBeUndefined();
    expect(cookies.wos_refresh_token.httpOnly).toBe(true);
    expect(savedExpiresAt!.getTime() - Date.now()).toBeLessThan(25 * 60 * 60 * 1000);
  });

  it('sets secure HTTPS proxy cookies and clears matching attributes on logout', async () => {
    const passwordHash = await bcrypt.hash('Workforce@123', 4);
    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-2',
          email: 'finance@workforceos.in',
          passwordHash,
          status: UserStatus.ACTIVE,
          tokenVersion: 1,
          failedLoginAttempts: 0,
          lockedUntil: null,
          mustChangePassword: false,
          userRole: { role: { code: 'FINANCE', isActive: true } },
          employee: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt-2' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const jwtService: any = { signAsync: jest.fn().mockResolvedValue('jwt-https') };
    const mailService: any = { sendEmail: jest.fn() };
    const auditLogs: any = { log: jest.fn() };
    const controller = new AuthController(
      new AuthService(prisma, jwtService, mailService, auditLogs),
    );

    const setCookies: Record<string, any> = {};
    const clearedCookies: Record<string, any> = {};
    const mockRes: any = {
      cookie: (name: string, _val: string, opts: any) => {
        setCookies[name] = opts;
      },
      clearCookie: (name: string, opts: any) => {
        clearedCookies[name] = opts;
      },
    };
    const httpsReq: any = {
      ip: '203.0.113.10',
      secure: false,
      headers: { 'x-forwarded-proto': 'https', 'user-agent': 'jest-https' },
      cookies: { wos_refresh_token: 'raw-refresh' },
    };

    const prevSameSite = process.env.COOKIE_SAME_SITE;
    process.env.COOKIE_SAME_SITE = 'none';
    try {
      await controller.login(
        { email: 'finance@workforceos.in', password: 'Workforce@123', rememberMe: true },
        httpsReq,
        mockRes,
      );
      expect(setCookies.wos_access_token.secure).toBe(true);
      expect(setCookies.wos_access_token.sameSite).toBe('none');
      expect(setCookies.wos_refresh_token.secure).toBe(true);

      await controller.logout(
        {
          userId: 'u-2',
          email: 'finance@workforceos.in',
          employeeId: null,
          departmentId: null,
          teamId: null,
          roles: ['FINANCE'],
          permissions: {},
        },
        {},
        httpsReq,
        mockRes,
      );
      expect(clearedCookies.wos_access_token).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/',
      });
      expect(clearedCookies.wos_refresh_token).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/',
      });
    } finally {
      if (prevSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
      else process.env.COOKIE_SAME_SITE = prevSameSite;
    }
  });

  it('resolves allowed CORS origins cleanly across env variables and blocks foreign origins', () => {
    const prevCors = process.env.CORS_ORIGINS;
    const prevWeb = process.env.APP_WEB_URL;
    const prevVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

    process.env.CORS_ORIGINS = 'https://workforceos-silk.vercel.app/, http://localhost:3000';
    process.env.APP_WEB_URL = 'https://app.workforceos.in/';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'workforceos-silk.vercel.app';

    try {
      const origins = resolveCorsOrigins();
      expect(origins).toContain('https://workforceos-silk.vercel.app');
      expect(origins).toContain('http://localhost:3000');
      expect(origins).toContain('https://app.workforceos.in');
      expect(isCorsOriginAllowed('https://workforceos-silk.vercel.app')).toBe(true);
      expect(isCorsOriginAllowed('https://evil.example.com')).toBe(false);
    } finally {
      if (prevCors === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = prevCors;
      if (prevWeb === undefined) delete process.env.APP_WEB_URL;
      else process.env.APP_WEB_URL = prevWeb;
      if (prevVercel === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      else process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercel;
    }
  });
});
