import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PermissionScope, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MailService } from '../../common/mail/mail.service';
import { AuditLogsService } from '../audit-logs/audit-logs.module';
import { AuthUserContext, maxScope } from '../../common/security/rbac';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetPasswordDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async login(dto: LoginDto, meta: { ipAddress?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            departmentId: true,
            designationId: true,
          },
        },
        userRole: { include: { role: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to repeated failed attempts');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is inactive or locked. Contact HR Administrator.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });
      await this.auditLogs.log({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { attempts },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const rememberMe = dto.rememberMe ?? true;
    const tokens = await this.issueTokenPair(user.id, user.email, user.tokenVersion, meta, rememberMe);

    await this.auditLogs.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { rememberMe },
    });

    const roles = user.userRole?.role?.isActive ? [user.userRole.role.code] : [];

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
        roles,
        employee: user.employee,
      },
    };
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    tokenVersion: number,
    meta: { ipAddress?: string; userAgent?: string },
    rememberMe = true,
  ) {
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, tv: tokenVersion },
      {
        secret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_workforceos_change_me',
        expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );

    const rawRefresh = crypto.randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefresh);
    const refreshTtlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + refreshTtlMs);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt,
      },
    });

    return { accessToken, refreshToken: rawRefresh, rememberMe };
  }

  async refresh(rawToken: string, meta: { ipAddress?: string; userAgent?: string }) {
    if (!rawToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (stored.user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('User account is inactive');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const isPersistent =
      stored.expiresAt.getTime() - stored.createdAt.getTime() > 2 * 24 * 60 * 60 * 1000;

    return this.issueTokenPair(
      stored.user.id,
      stored.user.email,
      stored.user.tokenVersion,
      meta,
      isPersistent,
    );
  }

  async logout(userId: string, rawToken?: string) {
    if (rawToken) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash: this.hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user && user.status === UserStatus.ACTIVE) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt },
      });

      const webUrl = process.env.APP_WEB_URL || 'http://localhost:3000';
      const resetLink = `${webUrl}/reset-password?token=${rawToken}`;
      await this.mailService.sendEmail({
        to: user.email,
        subject: 'WorkforceOS Password Reset Request',
        text: `Reset your password using the following link (valid for 1 hour): ${resetLink}`,
      });

      await this.auditLogs.log({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
      });
    }

    return {
      message: 'If an active account exists for this email, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      });
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditLogs.log({
      actorUserId: resetRecord.userId,
      actorEmail: resetRecord.user.email,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: resetRecord.userId,
    });

    return { message: 'Password has been reset successfully. You may now sign in.' };
  }

  async changePassword(userCtx: AuthUserContext, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userCtx.userId } });
    if (!user) throw new UnauthorizedException();

    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });

    await this.auditLogs.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
    });

    return { message: 'Password updated successfully' };
  }

  async getMe(userCtx: AuthUserContext) {
    const user = await this.prisma.user.findUnique({
      where: { id: userCtx.userId },
      select: {
        id: true,
        email: true,
        status: true,
        mustChangePassword: true,
        lastLoginAt: true,
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            workEmail: true,
            employmentStatus: true,
            department: { select: { id: true, name: true, code: true } },
            designation: { select: { id: true, title: true, code: true } },
          },
        },
      },
    });
    return {
      ...user,
      roles: userCtx.roles,
      permissions: userCtx.permissions,
    };
  }

  async getSessionFromToken(token?: string | null) {
    if (!token) {
      return { authenticated: false, user: null };
    }
    try {
      const payload = this.jwtService.verify<{ sub?: string; tv?: number }>(token);
      if (!payload?.sub) return { authenticated: false, user: null };

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              workEmail: true,
              employmentStatus: true,
              departmentId: true,
              teamId: true,
              deletedAt: true,
              department: { select: { id: true, name: true, code: true } },
              designation: { select: { id: true, title: true, code: true } },
            },
          },
          userRole: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        return { authenticated: false, user: null };
      }
      if (payload.tv !== undefined && payload.tv !== user.tokenVersion) {
        return { authenticated: false, user: null };
      }

      const roles: string[] = [];
      const permissions: Record<string, PermissionScope> = {};
      if (user.userRole?.role && user.userRole.role.isActive) {
        roles.push(user.userRole.role.code);
        for (const rp of user.userRole.role.rolePermissions) {
          const key = `${rp.permission.module}:${rp.permission.action}`;
          const best = maxScope(permissions[key] ?? null, rp.scope);
          if (best) permissions[key] = best;
        }
      }

      return {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          status: user.status,
          mustChangePassword: user.mustChangePassword,
          lastLoginAt: user.lastLoginAt,
          employee:
            user.employee && !user.employee.deletedAt
              ? {
                  id: user.employee.id,
                  employeeCode: user.employee.employeeCode,
                  firstName: user.employee.firstName,
                  lastName: user.employee.lastName,
                  workEmail: user.employee.workEmail,
                  employmentStatus: user.employee.employmentStatus,
                  department: user.employee.department,
                  designation: user.employee.designation,
                }
              : null,
          roles,
          permissions,
        },
      };
    } catch {
      return { authenticated: false, user: null };
    }
  }
}
