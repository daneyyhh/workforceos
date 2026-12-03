'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, Menu, Search, UserRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/components/providers/auth-provider';
import { api } from '@/lib/api';
import { primaryRole } from '@/lib/permissions';
import type { Notification } from '@/lib/types';
import { cn, fullName, humanize } from '@/lib/utils';
import { relativeTime } from '@/lib/format';

const TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  organization: 'Organization',
  departments: 'Departments',
  designations: 'Designations',
  teams: 'Teams',
  attendance: 'Attendance',
  shifts: 'Shifts',
  holidays: 'Holidays',
  leave: 'Leave',
  payroll: 'Payroll',
  talent: 'Talent Management',
  recruitment: 'Talent Management',
  onboarding: 'Onboarding',
  offboarding: 'Offboarding',
  performance: 'Performance',
  assets: 'Assets',
  documents: 'Documents',
  policies: 'Policies',
  legal: 'Legal & Privacy',
  reports: 'Reports',
  notifications: 'Notifications',
  settings: 'Settings',
  'my-profile': 'My Profile',
  'my-attendance': 'My Attendance',
  'my-leave': 'My Leave',
  'my-payslips': 'My Payslips',
  'my-assets': 'My Assets',
  'my-documents': 'My Documents',
  'my-reviews': 'My Reviews',
  'change-password': 'Change Password',
};

export function Header({ onOpenMobile }: { onOpenMobile: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { me, logout } = useAuth();
  const [search, setSearch] = useState('');

  const title = useMemo(() => {
    const segment = pathname.split('/').filter(Boolean)[0] ?? 'dashboard';
    return TITLES[segment] ?? humanize(segment);
  }, [pathname]);

  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => (await api.get<{ count: number }>('/notifications/unread-count')).data.count,
    refetchInterval: 60_000,
    enabled: Boolean(me),
  });

  const recent = useQuery({
    queryKey: ['notifications', 'recent'],
    queryFn: async () => (await api.get<Notification[]>('/notifications', { limit: 6 })).data,
    enabled: Boolean(me),
  });

  async function markAllRead() {
    await api.post('/notifications/read-all', {});
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  async function openNotification(notification: Notification) {
    if (!notification.readAt) {
      await api.post(`/notifications/${notification.id}/read`, {});
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
    if (notification.actionUrl) router.push(notification.actionUrl);
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
      <Button
        variant="ghost"
        size="icon-sm"
        className="lg:hidden"
        onClick={onOpenMobile}
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </Button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        <p className="hidden text-xs text-muted-foreground sm:block">
          {new Date().toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </p>
      </div>

      <form
        className="relative hidden w-64 md:block"
        onSubmit={(event) => {
          event.preventDefault();
          if (search.trim()) {
            router.push(`/employees?search=${encodeURIComponent(search.trim())}`);
          }
        }}
      >
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search employees…"
          aria-label="Search employees"
          className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </form>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="relative" aria-label="Notifications">
            <Bell className="h-4 w-4" />
            {unread.data ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
                {unread.data > 9 ? '9+' : unread.data}
              </span>
            ) : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <div className="flex items-center justify-between px-2 py-1.5">
            <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="text-xs font-medium text-primary hover:underline"
            >
              Mark all read
            </button>
          </div>
          <DropdownMenuSeparator />
          {(recent.data ?? []).length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              You are all caught up.
            </p>
          ) : (
            (recent.data ?? []).map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                onSelect={() => void openNotification(notification)}
                className={cn('flex-col items-start gap-0.5 py-2', !notification.readAt && 'bg-primary-muted/30')}
              >
                <span className="text-xs font-semibold">{notification.title}</span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{notification.message}</span>
                <span className="text-2xs text-muted-foreground">{relativeTime(notification.createdAt)}</span>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => router.push('/notifications')}>
            View all notifications
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-muted"
            aria-label="Account menu"
          >
            <Avatar firstName={me?.employee?.firstName} lastName={me?.employee?.lastName} size="sm" />
            <span className="hidden text-left sm:block">
              <span className="block max-w-[140px] truncate text-xs font-semibold text-foreground">
                {me?.employee ? fullName(me.employee) : me?.email}
              </span>
              <span className="block text-2xs text-muted-foreground">{primaryRole(me)}</span>
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>
            <p className="truncate text-sm font-semibold text-foreground">
              {me?.employee ? fullName(me.employee) : me?.email}
            </p>
            <p className="truncate text-xs font-normal text-muted-foreground">{me?.email}</p>
            <p className="truncate text-2xs font-medium text-primary">
              {primaryRole(me)}{me?.employee?.employeeCode ? ` · ${me.employee.employeeCode}` : ''}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => router.push('/my-profile')}>
            <UserRound className="h-4 w-4" /> My profile
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => router.push('/change-password')}>
            Change password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void logout()}
            className="text-danger focus:bg-danger-muted focus:text-danger"
          >
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
