'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, RefreshCcw } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { AttendanceTrendChart, DepartmentBarChart, PayrollLineChart } from '@/components/charts';
import { useAuth } from '@/components/providers/auth-provider';
import { Avatar } from '@/components/ui/avatar';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate, formatNumber, monthName, relativeTime } from '@/lib/format';
import { hasPermission, isEmployeeOnly, isFinance, isHrAdmin, isManager } from '@/lib/permissions';
import type { DashboardData } from '@/lib/types';
import { fullName } from '@/lib/utils';

function LedgerMetric({
  label,
  value,
  hint,
  href,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'danger'
          ? 'text-danger'
          : tone === 'primary'
            ? 'text-primary'
            : 'text-foreground';

  const body = (
    <div className="flex flex-col justify-between p-4 sm:p-5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </span>
      <span className={`type-metric mt-2 ${toneClass}`}>{value}</span>
      {hint ? <span className="mt-1.5 text-xs text-muted-foreground">{hint}</span> : null}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block transition-colors hover:bg-muted/35">
        {body}
      </Link>
    );
  }
  return body;
}

export default function DashboardPage() {
  const { me } = useAuth();
  const [date, setDate] = useState<string>('');

  const query = useQuery({
    queryKey: ['dashboard', date],
    queryFn: async () => (await api.get<DashboardData>('/dashboard', date ? { date } : undefined)).data,
  });

  const canApproveLeave = Boolean(hasPermission(me, 'leave', 'APPROVE'));
  const canViewPayroll = Boolean(hasPermission(me, 'payroll', 'READ'));
  const employeeRole = isEmployeeOnly(me);
  const financeRole = isFinance(me);
  const managerRole = isManager(me);
  const hrAdminRole = isHrAdmin(me);

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-14 w-80" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell">
        <ErrorState
          title="Dashboard unavailable"
          message={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const data = query.data;
  const k = data.kpis;
  const payrollChart = [...data.payrollOverview.runs]
    .filter((run) => ['FINALIZED', 'PAID', 'APPROVED'].includes(run.status))
    .reverse()
    .map((run) => ({
      period: `${monthName(run.month).slice(0, 3)} ${String(run.year).slice(2)}`,
      gross: Number(run.totalGross),
      net: Number(run.totalNetPay),
    }));

  const roleEyebrow = hrAdminRole
    ? 'HR Administration Dashboard'
    : financeRole
      ? 'Finance & Payroll Dashboard'
      : managerRole
        ? 'Manager Team Dashboard'
        : employeeRole
          ? 'Employee Self-Service Workspace'
          : 'Live workforce overview';

  const primaryAction = financeRole
    ? { label: 'Open Payroll Runs', href: '/payroll' }
    : managerRole
      ? { label: 'Manager Portal', href: '/workforce/manager' }
      : employeeRole
        ? { label: 'Check In / Attendance', href: '/my-attendance' }
        : { label: 'Review Attendance', href: '/attendance' };

  const selfServiceSection = data.selfService ? (
    <section className="surface-panel overflow-hidden" aria-label="My Self-Service Snapshot">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="type-section-title">My Self-Service Snapshot</h2>
          <p className="text-xs text-muted-foreground">
            {data.selfService.shift
              ? `Shift: ${data.selfService.shift.name} (${data.selfService.shift.startTime}–${data.selfService.shift.endTime})`
              : 'Standard work schedule'}
            {' · '}Unread alerts: {data.selfService.unreadNotifications}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant={employeeRole ? 'default' : 'outline'}>
            <Link href="/my-attendance">Check In / Attendance</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/my-leave">Apply Leave ({data.selfService.pendingLeaveRequests} pending)</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/my-payslips">Payslips</Link>
          </Button>
        </div>
      </div>

      <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Today&apos;s Attendance
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <StatusBadge status={data.selfService.todayAttendance?.status ?? 'PENDING'} />
            <span className="text-sm font-medium tabular-nums text-foreground">
              {data.selfService.todayAttendance?.workedMinutes
                ? `${Math.floor(data.selfService.todayAttendance.workedMinutes / 60)}h ${data.selfService.todayAttendance.workedMinutes % 60}m`
                : 'Not completed'}
            </span>
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Latest Payslip
          </p>
          {data.selfService.latestPayslip ? (
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                {monthName(data.selfService.latestPayslip.month)} {data.selfService.latestPayslip.year}
              </span>
              <span className="text-base font-semibold tabular-nums text-success">
                {formatCurrency(data.selfService.latestPayslip.netSalary)}
              </span>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No finalized payslips yet</p>
          )}
        </div>

        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Available Leave Balances
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2 text-xs">
            {data.selfService.leaveBalances.slice(0, 4).map((b) => (
              <div key={b.code}>
                <span className="block text-[10px] font-medium uppercase text-muted-foreground">{b.code}</span>
                <span className="font-semibold tabular-nums text-foreground">{Number(b.available).toFixed(1)}d</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  ) : null;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow={roleEyebrow}
        title={`Good ${greeting()}, ${me?.employee?.firstName ?? 'there'}`}
        description={`Operational summary as of ${formatDate(data.date)} · ${data.timezone}`}
        actions={
          <>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              aria-label="Dashboard date"
              className="h-9 rounded-lg border border-input bg-surface px-3 text-sm"
            />
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              <RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button asChild size="sm">
              <Link href={primaryAction.href}>
                {primaryAction.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      {/* Role-Specific Above-the-Fold Priority Band */}
      {employeeRole ? (
        selfServiceSection
      ) : financeRole && data.financeInsights ? (
        <section className="space-y-3" aria-label="Finance metrics overview">
          <div className="kpi-band grid-cols-2 lg:grid-cols-4">
            <LedgerMetric
              label="Payroll YTD net"
              value={formatCurrency(data.payrollOverview.ytdNet, { compact: true })}
              hint="Finalized + paid runs"
              tone="success"
              href="/payroll"
            />
            <LedgerMetric
              label="Runs awaiting payout"
              value={data.financeInsights.runsPendingPayment}
              hint="Finalized runs pending disbursement"
              tone={data.financeInsights.runsPendingPayment > 0 ? 'warning' : 'default'}
              href="/payroll"
            />
            <LedgerMetric
              label="Runs awaiting closure"
              value={data.financeInsights.runsPendingApprovalOrFinalization}
              hint="Draft / Previewed / Approved"
              tone="primary"
              href="/payroll"
            />
            <LedgerMetric
              label="Active client retainers"
              value={formatCurrency(data.financeInsights.activeClientRetainerMonthly, { compact: true })}
              hint="Monthly portfolio retainer"
              tone="default"
              href="/clients"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border/70 pb-3 text-xs text-muted-foreground">
            <span>
              Pending FnF settlements:{' '}
              <strong className="font-semibold tabular-nums text-foreground">
                {data.financeInsights.pendingFnfCount}
              </strong>
            </span>
            <span>
              Total employees:{' '}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatNumber(k.totalEmployees)}
              </strong>{' '}
              ({k.activeEmployees} active)
            </span>
            <span>
              Pending leave approvals:{' '}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatNumber(k.pendingLeaveApprovals)}
              </strong>
            </span>
          </div>
        </section>
      ) : managerRole && data.managerInsights ? (
        <section className="space-y-3" aria-label="Manager team overview">
          <div className="kpi-band grid-cols-2 lg:grid-cols-4">
            <LedgerMetric
              label="Managed team size"
              value={data.managerInsights.teamHeadcount}
              hint="Direct reports & department"
              href="/workforce/manager"
            />
            <LedgerMetric
              label="Present today"
              value={formatNumber(k.presentToday)}
              hint={`${k.onLeaveToday} on leave · ${k.absentToday} not checked in`}
              tone="success"
              href="/attendance"
            />
            <LedgerMetric
              label="Pending leave"
              value={formatNumber(k.pendingLeaveApprovals)}
              hint={`${k.pendingAdjustments} attendance corrections`}
              tone={k.pendingLeaveApprovals > 0 ? 'warning' : 'default'}
              href="/leave"
            />
            <LedgerMetric
              label="Pending team reviews"
              value={data.managerInsights.pendingReviews}
              hint={`${data.managerInsights.activeClientAssignments} client allocations`}
              tone="primary"
              href="/performance/reviews"
            />
          </div>
        </section>
      ) : (
        <section className="space-y-3" aria-label="HR executive overview">
          <div className="kpi-band grid-cols-2 lg:grid-cols-4">
            <LedgerMetric
              label="Total employees"
              value={formatNumber(k.totalEmployees)}
              hint={`${k.activeEmployees} active · ${k.newJoinersThisMonth} joined this month`}
              href="/employees"
            />
            <LedgerMetric
              label="Present today"
              value={formatNumber(k.presentToday)}
              hint={`${k.onLeaveToday} on leave · ${k.absentToday} not checked in`}
              tone={k.presentToday > 0 ? 'success' : 'default'}
              href="/attendance"
            />
            <LedgerMetric
              label="Pending approvals"
              value={formatNumber(k.pendingLeaveApprovals + k.pendingAdjustments)}
              hint={`${k.pendingLeaveApprovals} leave · ${k.pendingAdjustments} corrections`}
              tone={k.pendingLeaveApprovals + k.pendingAdjustments > 0 ? 'warning' : 'default'}
              href="/leave"
            />
            <LedgerMetric
              label="Payroll YTD net"
              value={formatCurrency(data.payrollOverview.ytdNet, { compact: true })}
              hint={
                data.financeInsights
                  ? `${data.financeInsights.runsPendingPayment} awaiting payout`
                  : 'Finalized + paid runs'
              }
              tone="success"
              href="/payroll"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-b border-border/70 pb-3 text-xs text-muted-foreground">
            <span>
              Open positions:{' '}
              <Link href="/recruitment" className="font-semibold tabular-nums text-foreground hover:text-primary">
                {formatNumber(k.openPositions)}
              </Link>
            </span>
            {data.financeInsights ? (
              <>
                <span>
                  Active client retainers:{' '}
                  <Link href="/clients" className="font-semibold tabular-nums text-foreground hover:text-primary">
                    {formatCurrency(data.financeInsights.activeClientRetainerMonthly, { compact: true })}
                  </Link>
                </span>
                <span>
                  Runs awaiting closure:{' '}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {data.financeInsights.runsPendingApprovalOrFinalization}
                  </strong>
                </span>
                <span>
                  Pending FnF settlements:{' '}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {data.financeInsights.pendingFnfCount}
                  </strong>
                </span>
              </>
            ) : null}
          </div>
        </section>
      )}

      {/* Non-employee roles keep concise Self-Service bar accessible without stealing top fold */}
      {!employeeRole ? selfServiceSection : null}

      {/* Primary Operational Workspace Split */}
      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <section className="surface-panel">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <div>
              <h2 className="type-section-title">
                {financeRole ? 'Payroll overview' : 'Attendance trend · last 14 days'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {financeRole
                  ? 'Finalized and disbursed monthly run progression'
                  : data.scope === 'ALL'
                    ? 'Company-wide daily presence cadence'
                    : 'Your authorized attendance scope'}
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href={financeRole ? '/payroll' : '/attendance'}>
                {financeRole ? 'Open payroll' : 'Open attendance'}
              </Link>
            </Button>
          </div>
          <div className="p-5">
            {financeRole ? (
              payrollChart.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No finalized payroll runs yet.</p>
              ) : (
                <PayrollLineChart data={payrollChart} />
              )
            ) : (
              <AttendanceTrendChart data={data.attendanceTrend} />
            )}
          </div>
        </section>

        <section className="surface-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="type-section-title">
              {employeeRole ? 'Upcoming holidays' : 'Pending leave approvals'}
            </h2>
            {!employeeRole && canApproveLeave ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/leave">Review all</Link>
              </Button>
            ) : (
              <Button asChild variant="ghost" size="sm">
                <Link href="/holidays">Calendar</Link>
              </Button>
            )}
          </div>
          <div className="flex-1 divide-y divide-border px-5">
            {employeeRole ? (
              data.upcomingHolidays.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No upcoming holidays.</p>
              ) : (
                data.upcomingHolidays.map((holiday) => (
                  <div key={holiday.id} className="flex items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{holiday.name}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(holiday.date)}</p>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {holiday.type.replaceAll('_', ' ')}
                    </span>
                  </div>
                ))
              )
            ) : data.pendingApprovals.leaves.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No pending leave requests in queue.
              </p>
            ) : (
              data.pendingApprovals.leaves.map((request) => (
                <div key={request.id} className="flex items-center justify-between gap-2 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar firstName={request.employee?.firstName} lastName={request.employee?.lastName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{fullName(request.employee)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {request.leaveType?.name} · {formatDate(request.startDate)} → {formatDate(request.endDate)} ·{' '}
                        {Number(request.totalDays)}d
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={request.status} />
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Secondary Analytics Row */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="surface-panel">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="type-section-title">
              {financeRole ? 'Attendance trend · last 14 days' : 'Headcount by department'}
            </h2>
          </div>
          <div className="p-5">
            {financeRole ? (
              <AttendanceTrendChart data={data.attendanceTrend} />
            ) : data.departmentDistribution.length ? (
              <DepartmentBarChart data={data.departmentDistribution.slice(0, 7)} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">No department data yet.</p>
            )}
          </div>
        </section>

        {canViewPayroll && !financeRole ? (
          <section className="surface-panel">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="type-section-title">Payroll overview</h2>
              <Button asChild variant="ghost" size="sm">
                <Link href={hrAdminRole ? '/payroll' : '/my-payslips'}>
                  {hrAdminRole ? 'Open payroll' : 'My payslips'}
                </Link>
              </Button>
            </div>
            <div className="p-5">
              {payrollChart.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No finalized payroll runs yet.</p>
              ) : (
                <PayrollLineChart data={payrollChart} />
              )}
            </div>
          </section>
        ) : (
          <section className="surface-panel">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="type-section-title">Headcount by department</h2>
            </div>
            <div className="p-5">
              {data.departmentDistribution.length ? (
                <DepartmentBarChart data={data.departmentDistribution.slice(0, 7)} />
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">No department data yet.</p>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Unified Bottom Operational Ledger */}
      <section className="kpi-band lg:grid-cols-3" aria-label="Calendar and recent activity">
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="type-section-title">Upcoming holidays</h2>
            <Link href="/holidays" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          {data.upcomingHolidays.length === 0 ? (
            <p className="py-3 text-xs text-muted-foreground">No upcoming holidays scheduled.</p>
          ) : (
            <div className="divide-y divide-border/70">
              {data.upcomingHolidays.slice(0, 4).map((holiday) => (
                <div key={holiday.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="font-medium text-foreground">{holiday.name}</span>
                  <span className="tabular-nums text-muted-foreground">{formatDate(holiday.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5">
          <h2 className="type-section-title mb-3">Birthdays &amp; anniversaries</h2>
          <div className="space-y-3 text-xs">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Upcoming birthdays
              </p>
              {data.upcomingBirthdays.length === 0 ? (
                <p className="text-muted-foreground">None in the next 30 days.</p>
              ) : (
                data.upcomingBirthdays.slice(0, 3).map((person) => (
                  <div key={person.id} className="flex items-center justify-between py-1">
                    <span className="truncate font-medium text-foreground">{person.name}</span>
                    <span className="text-muted-foreground">
                      {person.daysAway === 0 ? 'Today' : `in ${person.daysAway}d`}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="border-t border-border/70 pt-2">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Work anniversaries
              </p>
              {data.upcomingAnniversaries.length === 0 ? (
                <p className="text-muted-foreground">None in the next 30 days.</p>
              ) : (
                data.upcomingAnniversaries.slice(0, 3).map((person) => (
                  <div key={person.id} className="flex items-center justify-between py-1">
                    <span className="truncate font-medium text-foreground">{person.name}</span>
                    <span className="tabular-nums text-muted-foreground">{person.years} yr</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="p-5">
          <h2 className="type-section-title mb-3">Recent activity</h2>
          {data.recentActivities.length === 0 ? (
            <p className="py-3 text-xs text-muted-foreground">No recorded activity.</p>
          ) : (
            <div className="divide-y divide-border/70">
              {data.recentActivities.slice(0, 5).map((activity) => (
                <div key={String(activity.id)} className="py-2">
                  <p className="truncate text-xs font-medium text-foreground">
                    {String(activity.action).replaceAll('_', ' ')}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {String(activity.actorName ?? activity.actorEmail ?? 'System')}
                    {activity.actorRole ? ` · ${String(activity.actorRole)}` : ''} ·{' '}
                    {relativeTime(String(activity.createdAt))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}
