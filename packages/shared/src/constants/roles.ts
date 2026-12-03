export const SYSTEM_ROLES = {
  HR_ADMIN: 'HR_ADMIN',
  FINANCE: 'FINANCE',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
} as const;

export const FOUR_ROLE_CODES = [
  SYSTEM_ROLES.HR_ADMIN,
  SYSTEM_ROLES.FINANCE,
  SYSTEM_ROLES.MANAGER,
  SYSTEM_ROLES.EMPLOYEE,
] as const;

export const ROLE_LABELS: Record<SystemRoleCode, string> = {
  HR_ADMIN: 'HR Admin',
  FINANCE: 'Finance',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
};

export type SystemRoleCode = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES];

export const PERMISSION_MODULES = [
  'dashboard',
  'users',
  'roles',
  'employees',
  'employee_financial',
  'departments',
  'designations',
  'organization',
  'attendance',
  'shifts',
  'holidays',
  'leave',
  'payroll',
  'recruitment',
  'candidates',
  'interviews',
  'onboarding',
  'offboarding',
  'performance',
  'assets',
  'clients',
  'documents',
  'notifications',
  'reports',
  'audit_logs',
  'legal',
  'settings',
  'overtime',
  'biometrics',
  'workforce',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export const PERMISSION_ACTIONS = [
  'CREATE',
  'READ',
  'UPDATE',
  'DELETE',
  'APPROVE',
  'REJECT',
  'EXPORT',
  'PROCESS',
  'FINALIZE',
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const PERMISSION_SCOPES = ['ALL', 'DEPARTMENT', 'TEAM', 'SELF'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export interface PermissionGrant {
  module: PermissionModule;
  action: PermissionAction;
  scope: PermissionScope;
}
