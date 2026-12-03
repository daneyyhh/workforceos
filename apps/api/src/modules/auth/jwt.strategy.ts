import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PermissionScope, UserStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthUserContext, maxScope } from '../../common/security/rbac';

interface JwtPayload {
  sub: string;
  email: string;
  tv?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req) => req?.cookies?.['wos_access_token'] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_workforceos_change_me',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUserContext> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        employee: {
          select: {
            id: true,
            departmentId: true,
            teamId: true,
            deletedAt: true,
          },
        },
        userRole: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is inactive or unavailable');
    }

    if (payload.tv !== undefined && payload.tv !== user.tokenVersion) {
      throw new UnauthorizedException('Session invalidated due to account security update');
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
      userId: user.id,
      email: user.email,
      employeeId: user.employee && !user.employee.deletedAt ? user.employee.id : null,
      departmentId: user.employee && !user.employee.deletedAt ? user.employee.departmentId : null,
      teamId: user.employee && !user.employee.deletedAt ? user.employee.teamId : null,
      roles,
      permissions,
    };
  }
}
