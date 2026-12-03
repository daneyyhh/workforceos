import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionAction, PermissionScope, UserStatus } from '@prisma/client';
import { FOUR_ROLE_CODES, SYSTEM_ROLES } from '@workforceos/shared';
import {
  AuthUserContext,
  HierarchyScopeService,
  PERMISSIONS_KEY,
  PermissionsGuard,
  RequirePermission,
  hasPermission,
  isHrAdmin,
} from './rbac';
import { UsersService } from '../../modules/users/users.module';
import { RolesService } from '../../modules/roles/roles.module';

describe('WorkforceOS Four-Role RBAC Core', () => {
  it('defines exactly four canonical roles without extra legacy roles', () => {
    expect(FOUR_ROLE_CODES).toEqual(['HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE']);
    expect(Object.keys(SYSTEM_ROLES)).toEqual(['HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE']);
  });

  it('supports @RequirePermission module.action shorthand and enforces permissions in guard', () => {
    class DummyController {
      @RequirePermission('payroll.finalize')
      run() {}
    }

    const reflector = new Reflector();
    const metadata = reflector.getAllAndOverride(PERMISSIONS_KEY, [
      DummyController.prototype.run,
      DummyController,
    ]);
    expect(metadata).toEqual([{ module: 'payroll', action: PermissionAction.FINALIZE }]);

    const guard = new PermissionsGuard(reflector);
    const makeCtx = (user: AuthUserContext) =>
      ({
        getHandler: () => DummyController.prototype.run,
        getClass: () => DummyController,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as any;

    expect(
      guard.canActivate(
        makeCtx({
          userId: 'u-hr',
          email: 'hr@workforceos.in',
          employeeId: 'e-hr',
          departmentId: 'd-hr',
          teamId: null,
          roles: ['HR_ADMIN'],
          permissions: {},
        }),
      ),
    ).toBe(true);

    expect(() =>
      guard.canActivate(
        makeCtx({
          userId: 'u-fin',
          email: 'finance@workforceos.in',
          employeeId: 'e-fin',
          departmentId: 'd-fin',
          teamId: null,
          roles: ['FINANCE'],
          permissions: { 'payroll:PROCESS': PermissionScope.ALL },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('resolves hierarchy scopes tightly across SELF, TEAM, DEPARTMENT, and ALL', async () => {
    const prisma: any = {
      employee: {
        findMany: jest
          .fn()
          .mockImplementation((args: any) => {
            // Recursive reporting hierarchy mock
            if (args?.select?.reportingManagerId) {
              return Promise.resolve([
                { id: 'mgr', reportingManagerId: 'ceo' },
                { id: 'lead', reportingManagerId: 'mgr' },
                { id: 'dev1', reportingManagerId: 'lead' },
                { id: 'peer', reportingManagerId: 'ceo' },
              ]);
            }
            if (args?.where?.departmentId) {
              return Promise.resolve([{ id: 'mgr' }, { id: 'lead' }, { id: 'dev1' }]);
            }
            if (args?.where?.teamId) {
              return Promise.resolve([{ id: 'lead' }, { id: 'dev1' }]);
            }
            return Promise.resolve([]);
          }),
      },
      department: {
        findMany: jest.fn().mockResolvedValue([]), // Not department head in this test
      },
      team: {
        findMany: jest.fn().mockResolvedValue([{ id: 'team-1' }]),
      },
    };

    const scopeSvc = new HierarchyScopeService(prisma);
    const mgr: AuthUserContext = {
      userId: 'u-mgr',
      email: 'mgr@workforceos.in',
      employeeId: 'mgr',
      departmentId: 'dept-eng',
      teamId: null,
      roles: ['MANAGER'],
      permissions: { 'employees:READ': PermissionScope.DEPARTMENT },
    };

    const visible = await scopeSvc.resolveVisibleEmployeeIds(mgr, 'employees', PermissionAction.READ);
    expect(visible).toEqual(expect.arrayContaining(['mgr', 'lead', 'dev1']));
    // Unrelated peer reporting to CEO must NOT leak even within same department unless headed
    expect(visible).not.toContain('peer');

    const hrActor: AuthUserContext = {
      userId: 'u-hr',
      email: 'hr@workforceos.in',
      employeeId: 'hr',
      departmentId: 'dept-hr',
      teamId: null,
      roles: ['HR_ADMIN'],
      permissions: {},
    };
    expect(isHrAdmin(hrActor)).toBe(true);
    expect(hasPermission(hrActor, 'payroll', PermissionAction.FINALIZE)).toBe(PermissionScope.ALL);
    expect(await scopeSvc.resolveVisibleEmployeeIds(hrActor, 'employees', PermissionAction.READ)).toBeNull();
  });

  it('prevents self-escalation, multi-role assignment, and removing the last active HR Admin', async () => {
    const mockTx = {
      user: { update: jest.fn().mockResolvedValue({ id: 'u1', status: UserStatus.INACTIVE }) },
      userRole: { upsert: jest.fn(), findMany: jest.fn() },
      refreshToken: { updateMany: jest.fn() },
      employee: { findUnique: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    };

    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'hr-1',
          email: 'hr.admin@workforceos.in',
          status: UserStatus.ACTIVE,
          userRole: { roleId: 'role-hr', role: { id: 'role-hr', code: 'HR_ADMIN', name: 'HR Admin' } },
        }),
        count: jest.fn().mockResolvedValue(0), // 0 other active HR Admins left!
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({ id: 'role-emp', code: 'EMPLOYEE', name: 'Employee', isActive: true }),
      },
      $transaction: jest.fn((cb: any) => cb(mockTx)),
    };

    const auditLogs: any = { log: jest.fn() };
    const usersSvc = new UsersService(prisma, auditLogs);

    const selfHr: AuthUserContext = {
      userId: 'hr-1',
      email: 'hr.admin@workforceos.in',
      employeeId: 'e-hr',
      departmentId: 'd-hr',
      teamId: null,
      roles: ['HR_ADMIN'],
      permissions: {},
    };

    // Self-deactivation blocked
    await expect(
      usersSvc.update('hr-1', { status: UserStatus.INACTIVE }, selfHr),
    ).rejects.toThrow(ForbiddenException);

    // Self role change blocked
    await expect(
      usersSvc.update('hr-1', { roleId: 'role-emp' }, selfHr),
    ).rejects.toThrow(ForbiddenException);

    // Multi-role rejected
    await expect(
      usersSvc.create({ email: 'a@b.in', password: 'Password@123', roleIds: ['role-1', 'role-2'] }, selfHr),
    ).rejects.toThrow(BadRequestException);

    // Another HR Admin trying to deactivate the LAST active HR Admin is rejected
    const secondActor: AuthUserContext = {
      ...selfHr,
      userId: 'hr-2',
      email: 'other@workforceos.in',
    };
    await expect(
      usersSvc.update('hr-1', { status: UserStatus.INACTIVE }, secondActor),
    ).rejects.toThrow(BadRequestException);
  });

  it('locks RolesService to the four predefined roles and protects HR_ADMIN permissions', async () => {
    const prisma: any = {
      role: {
        findUnique: jest.fn().mockResolvedValue({ id: 'role-hr', code: 'HR_ADMIN', name: 'HR Admin' }),
      },
    };
    const rolesSvc = new RolesService(prisma, { log: jest.fn() } as any);
    const hrActor: AuthUserContext = {
      userId: 'hr-1',
      email: 'hr.admin@workforceos.in',
      employeeId: null,
      departmentId: null,
      teamId: null,
      roles: ['HR_ADMIN'],
      permissions: {},
    };

    await expect(
      rolesSvc.createRole({ code: 'SUPER_ADMIN', name: 'Super' }, hrActor),
    ).rejects.toThrow(BadRequestException);

    await expect(rolesSvc.deleteRole('role-hr')).rejects.toThrow(BadRequestException);

    await expect(
      rolesSvc.setRolePermissions('role-hr', { permissions: [] }, hrActor),
    ).rejects.toThrow(BadRequestException);
  });
});
