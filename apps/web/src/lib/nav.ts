import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Archive,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coins,
  Cookie,
  FileBarChart,
  FileCheck2,
  FileText,
  Fingerprint,
  FolderKanban,
  Gauge,
  GraduationCap,
  HandCoins,
  History,
  IdCard,
  Layers,
  LayoutDashboard,
  ListChecks,
  Lock,
  MapPin,
  Network,
  NotebookPen,
  Receipt,
  Repeat,
  Scale,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type { PermissionAction, PermissionScope } from './types';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  module?: string;
  action?: PermissionAction;
  minScope?: PermissionScope;
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, module: 'dashboard', action: 'READ', exact: true },
      { label: 'Notifications', href: '/notifications', icon: Sparkles },
    ],
  },
  {
    label: 'People',
    items: [
      { label: 'Employees', href: '/employees', icon: Users, module: 'employees', action: 'READ', minScope: 'TEAM' },
      { label: 'Organization', href: '/organization', icon: Network, module: 'organization', action: 'READ' },
      { label: 'Departments', href: '/departments', icon: Building2, module: 'departments', action: 'READ' },
      { label: 'Designations', href: '/designations', icon: IdCard, module: 'designations', action: 'READ' },
      { label: 'Teams', href: '/teams', icon: Layers, module: 'organization', action: 'READ' },
    ],
  },
  {
    label: 'Time & Attendance',
    items: [
      { label: 'Workforce Control', href: '/workforce/dashboard', icon: Gauge, module: 'workforce', action: 'READ', minScope: 'TEAM' },
      { label: 'Manager Portal', href: '/workforce/manager', icon: UserCheck, module: 'workforce', action: 'APPROVE', minScope: 'TEAM' },
      { label: 'Attendance', href: '/attendance', icon: ClipboardCheck, module: 'attendance', action: 'READ', minScope: 'TEAM', exact: true },
      { label: 'My Attendance', href: '/my-attendance', icon: Clock },
      { label: 'Locations & Geofence', href: '/attendance/locations', icon: MapPin, module: 'workforce', action: 'READ' },
      { label: 'Biometric Sync', href: '/attendance/biometrics', icon: Fingerprint, module: 'biometrics', action: 'READ' },
      { label: 'Anomalies', href: '/attendance/anomalies', icon: ShieldAlert, module: 'workforce', action: 'READ', minScope: 'TEAM' },
      { label: 'Timesheet', href: '/attendance/timesheet', icon: Timer, module: 'attendance', action: 'READ', minScope: 'TEAM' },
      { label: 'Corrections', href: '/attendance/adjustments', icon: ListChecks, module: 'attendance', action: 'READ', minScope: 'TEAM' },
      { label: 'Shifts', href: '/shifts', icon: CalendarDays, module: 'shifts', action: 'READ', minScope: 'TEAM', exact: true },
      { label: 'Shift Schedule', href: '/shifts/schedule', icon: CalendarDays, module: 'shifts', action: 'READ', minScope: 'TEAM' },
      { label: 'Shift Swaps', href: '/shifts/swaps', icon: Repeat, module: 'workforce', action: 'READ' },
      { label: 'Availability', href: '/workforce/availability', icon: Sparkles, module: 'workforce', action: 'READ' },
      { label: 'Overtime', href: '/overtime', icon: Timer, module: 'overtime', action: 'READ', minScope: 'TEAM' },
      { label: 'Holidays', href: '/holidays', icon: CalendarOff, module: 'holidays', action: 'READ' },
    ],
  },
  {
    label: 'Leave',
    items: [
      { label: 'Leave Requests', href: '/leave', icon: ClipboardList, module: 'leave', action: 'READ', minScope: 'TEAM' },
      { label: 'Leave Calendar', href: '/leave/calendar', icon: CalendarDays, module: 'leave', action: 'READ', minScope: 'TEAM' },
      { label: 'Leave Policies', href: '/leave/policies', icon: SlidersHorizontal, module: 'leave', action: 'UPDATE', minScope: 'ALL' },
      { label: 'My Leave', href: '/my-leave', icon: CalendarOff },
    ],
  },
  {
    label: 'Payroll',
    items: [
      { label: 'Payroll Runs', href: '/payroll', icon: Wallet, module: 'payroll', action: 'PROCESS', minScope: 'ALL' },
      { label: 'Salary Structures', href: '/payroll/structures', icon: Layers, module: 'payroll', action: 'PROCESS', minScope: 'ALL' },
      { label: 'Components', href: '/payroll/components', icon: Coins, module: 'payroll', action: 'PROCESS', minScope: 'ALL' },
      { label: 'Statutory Rules', href: '/payroll/statutory', icon: FileCheck2, module: 'payroll', action: 'PROCESS', minScope: 'ALL' },
      { label: 'Payslips', href: '/payroll/payslips', icon: Receipt, module: 'payroll', action: 'PROCESS', minScope: 'ALL' },
      { label: 'My Payslips', href: '/my-payslips', icon: HandCoins },
    ],
  },
  {
    label: 'Talent',
    items: [
      { label: 'Talent Overview', href: '/talent', icon: Gauge, module: 'recruitment', action: 'READ', minScope: 'TEAM', exact: true },
      { label: 'Job Openings', href: '/recruitment', icon: Briefcase, module: 'recruitment', action: 'READ', minScope: 'TEAM', exact: true },
      { label: 'Pipeline', href: '/recruitment/pipeline', icon: FolderKanban, module: 'candidates', action: 'READ', minScope: 'TEAM' },
      { label: 'Candidates', href: '/recruitment/candidates', icon: UserPlus, module: 'candidates', action: 'READ', minScope: 'TEAM' },
      { label: 'Interviews', href: '/recruitment/interviews', icon: CalendarDays, module: 'interviews', action: 'READ', minScope: 'TEAM' },
      { label: 'Offers', href: '/recruitment/offers', icon: FileCheck2, module: 'candidates', action: 'APPROVE', minScope: 'ALL' },
      { label: 'Onboarding', href: '/onboarding', icon: GraduationCap, module: 'onboarding', action: 'READ', minScope: 'TEAM' },
      { label: 'Offboarding', href: '/offboarding', icon: UserMinus, module: 'offboarding', action: 'READ', minScope: 'TEAM' },
      { label: 'Performance', href: '/performance', icon: TrendingUp, module: 'performance', action: 'READ', minScope: 'TEAM' },
      { label: 'Goals', href: '/performance/goals', icon: Target, module: 'performance', action: 'READ', minScope: 'TEAM' },
      { label: 'Reviews', href: '/performance/reviews', icon: Award, module: 'performance', action: 'READ', minScope: 'TEAM' },
      { label: 'My Reviews', href: '/my-reviews', icon: NotebookPen },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Clients', href: '/clients', icon: Briefcase, module: 'clients', action: 'READ', minScope: 'TEAM' },
      { label: 'Assets', href: '/assets', icon: Archive, module: 'assets', action: 'READ', minScope: 'TEAM' },
      { label: 'My Assets', href: '/my-assets', icon: Archive },
      { label: 'Documents', href: '/documents', icon: FileText, module: 'documents', action: 'READ', minScope: 'ALL' },
      { label: 'My Documents', href: '/my-documents', icon: FolderKanban },
      { label: 'Policies', href: '/policies', icon: FileCheck2 },
      { label: 'Reports', href: '/reports', icon: FileBarChart, module: 'reports', action: 'READ', minScope: 'TEAM' },
    ],
  },
  {
    label: 'Self Service',
    items: [
      { label: 'My Profile', href: '/my-profile', icon: UserCog },
      { label: 'Change Password', href: '/change-password', icon: Lock },
    ],
  },
  {
    label: 'Legal & Privacy',
    items: [
      { label: 'Legal & Privacy Hub', href: '/legal', icon: Scale, exact: true },
      { label: 'Privacy Policy', href: '/legal/privacy', icon: ShieldCheck },
      { label: 'Cookie Policy', href: '/legal/cookies', icon: Cookie },
      { label: 'Terms & Conditions', href: '/legal/terms', icon: FileText },
      { label: 'Privacy Requests', href: '/legal/requests', icon: UserCheck },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', href: '/settings/users', icon: Users, module: 'users', action: 'READ', minScope: 'ALL' },
      { label: 'Roles & Permissions', href: '/settings/roles', icon: ShieldCheck, module: 'roles', action: 'READ', minScope: 'ALL' },
      { label: 'Company Profile', href: '/settings/company', icon: Building2, module: 'settings', action: 'READ', minScope: 'ALL' },
      { label: 'Attendance Policy', href: '/settings/attendance', icon: Activity, module: 'settings', action: 'UPDATE', minScope: 'ALL' },
      { label: 'Notification Settings', href: '/settings/notifications', icon: SlidersHorizontal, module: 'settings', action: 'UPDATE', minScope: 'ALL' },
      { label: 'Audit Logs', href: '/settings/audit-logs', icon: History, module: 'audit_logs', action: 'READ', minScope: 'ALL' },
      { label: 'Analytics', href: '/settings/analytics', icon: BarChart3, module: 'reports', action: 'READ', minScope: 'TEAM' },
      { label: 'System Health', href: '/settings/health', icon: Gauge, module: 'settings', action: 'UPDATE', minScope: 'ALL' },
    ],
  },
];
