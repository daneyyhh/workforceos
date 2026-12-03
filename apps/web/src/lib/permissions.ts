import type { Me, PermissionAction, PermissionScope } from './types';

export const SYSTEM_ROLE_CODES = ['HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE'] as const;
export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[number];

const SCOPE_RANK: Record<PermissionScope, number> = {
  ALL: 4,
  DEPARTMENT: 3,
  TEAM: 2,
  SELF: 1,
};

export function isHrAdmin(me: Me | null | undefined): boolean {
  return Boolean(me?.roles?.includes('HR_ADMIN'));
}

export function isFinance(me: Me | null | undefined): boolean {
  return Boolean(me?.roles?.includes('FINANCE'));
}

export function isManager(me: Me | null | undefined): boolean {
  return Boolean(me?.roles?.includes('MANAGER'));
}

export function isEmployeeOnly(me: Me | null | undefined): boolean {
  return Boolean(me?.roles?.includes('EMPLOYEE')) && !isHrAdmin(me) && !isFinance(me) && !isManager(me);
}

export function hasPermission(
  me: Me | null | undefined,
  module: string,
  action: PermissionAction,
): PermissionScope | null {
  if (!me) return null;
  if (me.roles.includes('HR_ADMIN')) return 'ALL';
  return me.permissions[`${module}:${action}`] ?? null;
}

export function atLeastScope(
  me: Me | null | undefined,
  module: string,
  action: PermissionAction,
  minimum: PermissionScope,
): boolean {
  const actual = hasPermission(me, module, action);
  if (!actual) return false;
  return SCOPE_RANK[actual] >= SCOPE_RANK[minimum];
}

export function hasAnyRole(me: Me | null | undefined, roles: string[]): boolean {
  if (!me) return false;
  if (me.roles.includes('HR_ADMIN')) return true;
  return roles.some((role) => me.roles.includes(role));
}

export function isSelfServiceOnly(me: Me | null | undefined): boolean {
  if (!me) return true;
  if (me.roles.includes('HR_ADMIN')) return false;
  return !Object.keys(me.permissions).some(
    (key) => me.permissions[key] !== 'SELF' && !key.startsWith('departments:') && !key.startsWith('designations:') && !key.startsWith('holidays:') && !key.startsWith('organization:'),
  );
}

const ROLE_DISPLAY: Record<string, string> = {
  HR_ADMIN: 'HR Admin',
  FINANCE: 'Finance',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
};

export function primaryRole(me: Me | null | undefined): string {
  if (!me || me.roles.length === 0) return 'Employee';
  const order: SystemRoleCode[] = ['HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE'];
  const found = order.find((role) => me.roles.includes(role)) ?? me.roles[0];
  return ROLE_DISPLAY[found] ?? found.replaceAll('_', ' ');
}

const ROLE_ACCESS_LEVELS: Record<string, string> = {
  HR_ADMIN: 'Full Administrative Access',
  FINANCE: 'Finance & Payroll Access',
  MANAGER: 'Team & Department Access',
  EMPLOYEE: 'Personal Self-Service Access',
};

export function roleAccessLevel(codeOrMe?: string | Me | null): string {
  if (!codeOrMe) return 'Personal Self-Service Access';
  const code =
    typeof codeOrMe === 'string'
      ? codeOrMe
      : (['HR_ADMIN', 'FINANCE', 'MANAGER', 'EMPLOYEE'].find((r) => codeOrMe.roles?.includes(r)) ??
        codeOrMe.roles?.[0] ??
        'EMPLOYEE');
  return ROLE_ACCESS_LEVELS[code] ?? 'Standard Access';
}

interface RouteGuardRule {
  prefix: string;
  exact?: boolean;
  check: (me: Me) => boolean;
}

const ROUTE_GUARD_RULES: RouteGuardRule[] = [
  { prefix: '/dashboard', check: () => true },
  { prefix: '/notifications', check: () => true },
  { prefix: '/my-profile', check: () => true },
  { prefix: '/change-password', check: () => true },
  { prefix: '/my-attendance', check: () => true },
  { prefix: '/my-leave', check: () => true },
  { prefix: '/my-payslips', check: () => true },
  { prefix: '/my-documents', check: () => true },
  { prefix: '/my-assets', check: () => true },
  { prefix: '/my-reviews', check: () => true },
  { prefix: '/policies', check: () => true },
  { prefix: '/holidays', check: (me) => Boolean(hasPermission(me, 'holidays', 'READ')) },
  { prefix: '/organization', check: (me) => Boolean(hasPermission(me, 'organization', 'READ')) },
  { prefix: '/departments', check: (me) => Boolean(hasPermission(me, 'departments', 'READ')) },
  { prefix: '/designations', check: (me) => Boolean(hasPermission(me, 'designations', 'READ')) },
  { prefix: '/teams', check: (me) => Boolean(hasPermission(me, 'organization', 'READ')) },

  { prefix: '/employees/new', check: (me) => Boolean(hasPermission(me, 'employees', 'CREATE')) },
  { prefix: '/employees', check: (me) => atLeastScope(me, 'employees', 'READ', 'TEAM') },

  { prefix: '/workforce/manager', check: (me) => Boolean(hasPermission(me, 'workforce', 'APPROVE')) },
  { prefix: '/workforce', check: (me) => Boolean(hasPermission(me, 'workforce', 'READ')) },

  { prefix: '/attendance/biometrics', check: (me) => Boolean(hasPermission(me, 'biometrics', 'READ')) },
  { prefix: '/attendance/locations', check: (me) => Boolean(hasPermission(me, 'workforce', 'READ')) },
  { prefix: '/attendance/anomalies', check: (me) => Boolean(hasPermission(me, 'workforce', 'READ')) },
  { prefix: '/attendance', check: (me) => atLeastScope(me, 'attendance', 'READ', 'TEAM') },

  { prefix: '/shifts/swaps', check: (me) => Boolean(hasPermission(me, 'workforce', 'READ')) },
  { prefix: '/shifts', check: (me) => atLeastScope(me, 'shifts', 'READ', 'TEAM') },
  { prefix: '/overtime', check: (me) => atLeastScope(me, 'overtime', 'READ', 'TEAM') },

  { prefix: '/leave/policies', check: (me) => Boolean(hasPermission(me, 'leave', 'UPDATE') || hasPermission(me, 'leave', 'CREATE')) },
  { prefix: '/leave', check: (me) => atLeastScope(me, 'leave', 'READ', 'TEAM') },

  { prefix: '/payroll', check: (me) => Boolean(hasPermission(me, 'payroll', 'PROCESS')) },

  { prefix: '/talent/offers', check: (me) => Boolean(hasPermission(me, 'candidates', 'APPROVE')) },
  { prefix: '/talent/interviews', check: (me) => Boolean(hasPermission(me, 'interviews', 'READ')) },
  { prefix: '/talent/candidates', check: (me) => Boolean(hasPermission(me, 'candidates', 'READ')) },
  { prefix: '/talent/pipeline', check: (me) => Boolean(hasPermission(me, 'candidates', 'READ')) },
  { prefix: '/talent', check: (me) => Boolean(hasPermission(me, 'recruitment', 'READ')) },
  { prefix: '/recruitment/offers', check: (me) => Boolean(hasPermission(me, 'candidates', 'APPROVE')) },
  { prefix: '/recruitment/interviews', check: (me) => Boolean(hasPermission(me, 'interviews', 'READ')) },
  { prefix: '/recruitment/candidates', check: (me) => Boolean(hasPermission(me, 'candidates', 'READ')) },
  { prefix: '/recruitment/pipeline', check: (me) => Boolean(hasPermission(me, 'candidates', 'READ')) },
  { prefix: '/recruitment', check: (me) => Boolean(hasPermission(me, 'recruitment', 'READ')) },

  { prefix: '/onboarding', check: (me) => Boolean(hasPermission(me, 'onboarding', 'READ')) },
  { prefix: '/offboarding', check: (me) => Boolean(hasPermission(me, 'offboarding', 'READ')) },
  { prefix: '/performance', check: (me) => atLeastScope(me, 'performance', 'READ', 'TEAM') },
  { prefix: '/assets', check: (me) => atLeastScope(me, 'assets', 'READ', 'TEAM') },
  { prefix: '/documents', check: (me) => atLeastScope(me, 'documents', 'READ', 'ALL') },
  { prefix: '/reports', check: (me) => Boolean(hasPermission(me, 'reports', 'READ')) },

  { prefix: '/settings/users', check: (me) => Boolean(hasPermission(me, 'users', 'READ')) },
  { prefix: '/settings/roles', check: (me) => Boolean(hasPermission(me, 'roles', 'READ')) },
  { prefix: '/settings/permissions', check: (me) => Boolean(hasPermission(me, 'roles', 'READ')) },
  { prefix: '/settings/audit-logs', check: (me) => Boolean(hasPermission(me, 'audit_logs', 'READ')) },
  { prefix: '/settings/analytics', check: (me) => Boolean(hasPermission(me, 'reports', 'READ')) },
  { prefix: '/settings/health', check: (me) => Boolean(hasPermission(me, 'settings', 'UPDATE')) },
  { prefix: '/settings', check: (me) => Boolean(hasPermission(me, 'settings', 'READ')) },
  { prefix: '/legal', check: () => true },
];

export function sanitizeSafeRedirectPath(requestedNext?: string | null): string | null {
  if (!requestedNext) return null;
  const trimmed = requestedNext.trim();
  if (!trimmed || !trimmed.startsWith('/')) return null;

  // Reject control characters, backslashes, protocol-relative slashes, or encoded bypasses
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed) || trimmed.startsWith('//')) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('/%2f') || lower.startsWith('/%5c') || /^\/[a-z0-9+.-]+:/i.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, 'https://workforceos.local');
    if (parsed.origin !== 'https://workforceos.local') return null;

    const cleanPathname = parsed.pathname.replace(/\/+$/, '') || '/';
    if (
      cleanPathname === '/' ||
      cleanPathname === '/login' ||
      cleanPathname.startsWith('/login/') ||
      cleanPathname === '/forgot-password' ||
      cleanPathname.startsWith('/forgot-password/') ||
      cleanPathname === '/reset-password' ||
      cleanPathname.startsWith('/reset-password/') ||
      cleanPathname === '/auth-error' ||
      cleanPathname.startsWith('/auth-error/')
    ) {
      return null;
    }

    return `${cleanPathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function canAccessRoute(me: Me | null | undefined, pathname: string): boolean {
  if (!me) return false;
  if (isHrAdmin(me)) return true;

  let normalizedPathname = pathname;
  try {
    const parsed = new URL(pathname.startsWith('/') ? pathname : `/${pathname}`, 'https://workforceos.local');
    normalizedPathname = parsed.pathname.replace(/\/+$/, '') || '/';
  } catch {
    normalizedPathname = pathname.split(/[?#]/)[0]?.replace(/\/+$/, '') || '/';
  }

  // Match longest prefix first so sub-routes like /payroll/runs or /employees/new win over /employees
  const sorted = [...ROUTE_GUARD_RULES].sort((a, b) => b.prefix.length - a.prefix.length);
  const match = sorted.find((rule) =>
    rule.exact
      ? normalizedPathname === rule.prefix
      : normalizedPathname === rule.prefix || normalizedPathname.startsWith(`${rule.prefix}/`),
  );
  if (!match) return true;
  return match.check(me);
}

export function getRoleLandingPath(
  me: Me | null | undefined,
  requestedNext?: string | null,
): string {
  const safeNext = sanitizeSafeRedirectPath(requestedNext);
  if (safeNext && canAccessRoute(me, safeNext)) {
    return safeNext;
  }

  if (isHrAdmin(me)) return '/dashboard?workspace=hr';
  if (isFinance(me)) return '/dashboard?workspace=finance';
  if (isManager(me)) return '/dashboard?workspace=manager';
  return '/dashboard?workspace=self-service';
}
