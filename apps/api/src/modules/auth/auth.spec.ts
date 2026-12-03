import { UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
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
});
