'use client';

import { Activity, BarChart3, Building2, Gauge, History, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/providers/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/states';
import { primaryRole, roleAccessLevel } from '@/lib/permissions';
import { fullName } from '@/lib/utils';

const ITEMS = [
  { href: '/settings/users', title: 'Users', desc: 'Provision accounts, lock/unlock login, and assign roles.', icon: Users },
  { href: '/settings/roles', title: 'Roles & Permissions', desc: 'Configure granular module permissions and scopes.', icon: ShieldCheck },
  { href: '/settings/company', title: 'Company Profile', desc: 'Legal entity, PAN/TAN/GST/PF/ESI codes, and timezone.', icon: Building2 },
  { href: '/settings/attendance', title: 'Attendance Policy', desc: 'Working days, office timings, grace period, and overtime.', icon: Activity },
  { href: '/settings/notifications', title: 'Notifications', desc: 'Configure email/in-app delivery and automated reminders.', icon: SlidersHorizontal },
  { href: '/settings/audit-logs', title: 'Audit Logs', desc: 'Inspect immutable system and financial audit records.', icon: History },
  { href: '/settings/analytics', title: 'Analytics', desc: 'Enterprise workforce and expenditure reporting.', icon: BarChart3 },
  { href: '/settings/health', title: 'System Health', desc: 'Monitor database connectivity and API uptime.', icon: Gauge },
];

export default function SettingsIndexPage() {
  const { me } = useAuth();
  const displayName = me?.employee ? fullName(me.employee) : me?.email ?? '—';

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="System & Account Settings"
        description="Central configuration for WorkforceOS access control, statutory identity, and policies."
      />
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold text-foreground">{displayName}</p>
              <Badge variant="default">{primaryRole(me)}</Badge>
              <Badge variant="success">{roleAccessLevel(me)}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {me?.email ?? '—'}
              {me?.employee?.employeeCode ? ` · ${me.employee.employeeCode}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/my-profile" className="text-xs font-medium text-primary hover:underline">
              View profile
            </Link>
            <span className="text-muted-foreground">·</span>
            <Link href="/change-password" className="text-xs font-medium text-primary hover:underline">
              Account & credentials
            </Link>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}>
              <Card className="h-full transition-colors hover:border-primary/50">
                <CardHeader className="flex-row items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-muted text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <CardTitle className="text-sm">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
