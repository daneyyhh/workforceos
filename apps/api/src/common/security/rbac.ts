import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { PermissionAction, PermissionScope } from '@prisma/client';
import { PermissionModule, SYSTEM_ROLES } from '@workforceos/shared';
import { PrismaService } from '../prisma/prisma.service';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface RequiredPermissionMeta {
  module: PermissionModule | string;
  action: PermissionAction;
}

export const PERMISSIONS_KEY = 'requiredPermissions';
export const RequirePermissions = (...permissions: RequiredPermissionMeta[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

const ACTION_ALIAS: Record<string, PermissionAction> = {
  create: PermissionAction.CREATE,
  read: PermissionAction.READ,
  update: PermissionAction.UPDATE,
  delete: PermissionAction.DELETE,
  approve: PermissionAction.APPROVE,
  reject: PermissionAction.REJECT,
  export: PermissionAction.EXPORT,
  process: PermissionAction.PROCESS,
  finalize: PermissionAction.FINALIZE,
  manage: PermissionAction.UPDATE,
};

/**
 * Shorthand permission decorator supporting dot-notation strings like `'employees.read'` or `'payroll.finalize'`.
 */
export const RequirePermission = (...permissions: string[]) => {
  const metas: RequiredPermissionMeta[] = permissions.map((spec) => {
    const [mod, actRaw] = spec.split('.');
    const act = ACTION_ALIAS[(actRaw ?? 'read').toLowerCase()];
    if (!mod || !act) {
      throw new Error(`Invalid @RequirePermission specification: "${spec}"`);
    }
    return { module: mod, action: act };
  });
  return SetMetadata(PERMISSIONS_KEY, metas);
};

export interface AuthUserContext {
  userId: string;
  email: string;
  employeeId: string | null;
  departmentId: string | null;
  teamId: string | null;
  roles: string[];
  permissions: Record<string, PermissionScope>;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserContext => {
    const req = ctx.switchToHttp().getRequest<{ user: AuthUserContext }>();
    return req.user;
  },
);

export function isHrAdmin(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user?.roles?.includes(SYSTEM_ROLES.HR_ADMIN));
}

export function isFinanceUser(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user?.roles?.includes(SYSTEM_ROLES.FINANCE));
}

export function isManagerUser(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user?.roles?.includes(SYSTEM_ROLES.MANAGER));
}

export function isEmployeeUser(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user?.roles?.includes(SYSTEM_ROLES.EMPLOYEE));
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    return super.canActivate(context);
  }
}

const SCOPE_RANK: Record<PermissionScope, number> = {
  SELF: 1,
  TEAM: 2,
  DEPARTMENT: 3,
  ALL: 4,
};

export function hasPermission(
  user: AuthUserContext,
  module: string,
  action: PermissionAction,
): PermissionScope | null {
  if (isHrAdmin(user)) {
    return PermissionScope.ALL;
  }
  return user.permissions[`${module}:${action}`] ?? null;
}

export function maxScope(a: PermissionScope | null, b: PermissionScope | null): PermissionScope | null {
  if (!a) return b;
  if (!b) return a;
  return SCOPE_RANK[a] >= SCOPE_RANK[b] ? a : b;
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<RequiredPermissionMeta[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: AuthUserContext }>();
    const user = req.user;
    if (!user) {
      throw new ForbiddenException('Authentication context missing');
    }

    if (isHrAdmin(user)) {
      return true;
    }

    for (const perm of required) {
      const grantedScope = user.permissions[`${perm.module}:${perm.action}`];
      if (!grantedScope) {
        throw new ForbiddenException(
          `Missing required permission: ${perm.module}:${perm.action}`,
        );
      }
    }

    return true;
  }
}

@Injectable()
export class HierarchyScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves all employee IDs visible to the caller based on granted permission scope.
   * Returns null when scope is ALL (unrestricted across company).
   */
  async resolveVisibleEmployeeIds(
    user: AuthUserContext,
    module: string,
    action: PermissionAction = PermissionAction.READ,
  ): Promise<string[] | null> {
    const scope = hasPermission(user, module, action);
    if (!scope) {
      throw new ForbiddenException(`Access denied for ${module}:${action}`);
    }
    if (scope === PermissionScope.ALL) {
      return null;
    }
    if (scope === PermissionScope.SELF) {
      return user.employeeId ? [user.employeeId] : [];
    }

    if (!user.employeeId) {
      return [];
    }

    if (scope === PermissionScope.DEPARTMENT) {
      const ids = new Set<string>([user.employeeId]);
      // Include members of any department this manager formally heads, or their own department if head/reporting tree
      const headedDepts = await this.prisma.department.findMany({
        where: { headEmployeeId: user.employeeId, isActive: true, deletedAt: null },
        select: { id: true },
      });
      const deptIdsToInclude = new Set<string>(headedDepts.map((d) => d.id));
      if (deptIdsToInclude.size > 0) {
        const deptEmps = await this.prisma.employee.findMany({
          where: { departmentId: { in: Array.from(deptIdsToInclude) }, deletedAt: null },
          select: { id: true },
        });
        for (const e of deptEmps) ids.add(e.id);
      }

      // Always include all direct & indirect reportees across reporting hierarchy + led teams
      const ledTeams = await this.prisma.team.findMany({
        where: { leadId: user.employeeId, isActive: true },
        select: { id: true },
      });
      if (ledTeams.length > 0) {
        const teamEmps = await this.prisma.employee.findMany({
          where: { teamId: { in: ledTeams.map((t) => t.id) }, deletedAt: null },
          select: { id: true },
        });
        for (const e of teamEmps) ids.add(e.id);
      }

      const subordinateIds = await this.getRecursiveReporteeIds(user.employeeId);
      for (const sid of subordinateIds) ids.add(sid);
      return Array.from(ids);
    }

    // TEAM scope: direct/indirect reportees + teams led by caller
    const ids = new Set<string>([user.employeeId]);
    const ledTeams = await this.prisma.team.findMany({
      where: { leadId: user.employeeId, isActive: true },
      select: { id: true },
    });
    if (ledTeams.length > 0) {
      const teamEmps = await this.prisma.employee.findMany({
        where: { teamId: { in: ledTeams.map((t) => t.id) }, deletedAt: null },
        select: { id: true },
      });
      for (const e of teamEmps) ids.add(e.id);
    }
    const subordinateIds = await this.getRecursiveReporteeIds(user.employeeId);
    for (const sid of subordinateIds) ids.add(sid);
    return Array.from(ids);
  }

  async getRecursiveReporteeIds(managerEmployeeId: string): Promise<string[]> {
    const all = await this.prisma.employee.findMany({
      where: { deletedAt: null },
      select: { id: true, reportingManagerId: true },
    });
    const byManager = new Map<string, string[]>();
    for (const emp of all) {
      if (emp.reportingManagerId) {
        const list = byManager.get(emp.reportingManagerId) ?? [];
        list.push(emp.id);
        byManager.set(emp.reportingManagerId, list);
      }
    }
    const visited = new Set<string>();
    const queue = [...(byManager.get(managerEmployeeId) ?? [])];
    while (queue.length > 0) {
      const nextId = queue.shift()!;
      if (visited.has(nextId)) continue;
      visited.add(nextId);
      const children = byManager.get(nextId) ?? [];
      for (const child of children) {
        if (!visited.has(child)) queue.push(child);
      }
    }
    return Array.from(visited);
  }
}
