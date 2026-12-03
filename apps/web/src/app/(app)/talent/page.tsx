'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, RefreshCcw } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/providers/auth-provider';
import { TalentNav } from '@/components/talent/talent-nav';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, formatNumber, relativeTime } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { TalentDashboardData } from '@/lib/types';
import { CANDIDATE_STAGES } from '@workforceos/shared';

export default function TalentDashboardPage() {
  const { me } = useAuth();
  const canCreateJob = Boolean(hasPermission(me, 'recruitment', 'CREATE'));

  const query = useQuery({
    queryKey: ['talent', 'dashboard'],
    queryFn: async () => (await api.get<TalentDashboardData>('/talent/dashboard')).data,
  });

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell space-y-4">
        <TalentNav />
        <ErrorState
          title="Talent dashboard unavailable"
          message={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const data = query.data;
  const stageCounts = new Map(data.candidatesByStage.map((s) => [s.stage, s._count.id]));
  const maxStageCount = Math.max(1, ...data.candidatesByStage.map((s) => s._count.id));

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Talent Management Dashboard"
        description="Real-time hiring funnel metrics, active requisitions, upcoming interviews, and recruitment activity."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              <RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </Button>
            {canCreateJob ? (
              <Button asChild size="sm">
                <Link href="/recruitment">Manage jobs</Link>
              </Button>
            ) : null}
          </>
        }
      />

      <TalentNav />

      <div className="kpi-band grid-cols-2 lg:grid-cols-4">
        <Link href="/recruitment" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Active job openings</p>
          <p className="type-metric mt-2 text-primary">{formatNumber(data.activeJobOpenings)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Currently OPEN requisitions</p>
        </Link>
        <Link href="/recruitment/candidates" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Total candidates</p>
          <p className="type-metric mt-2">{formatNumber(data.totalCandidates)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{formatNumber(data.applicationsReceived)} applications received</p>
        </Link>
        <Link href="/recruitment/interviews" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Interviews scheduled</p>
          <p className="type-metric mt-2 text-warning">{formatNumber(data.interviewsScheduled)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Upcoming / active rounds</p>
        </Link>
        <Link href="/recruitment/offers" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Offers sent</p>
          <p className="type-metric mt-2">{formatNumber(data.offersSent)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Sent or accepted offers</p>
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-b border-border/70 pb-3 text-xs text-muted-foreground">
        <span>
          Shortlisted:{' '}
          <strong className="font-semibold tabular-nums text-foreground">{formatNumber(data.candidatesShortlisted)}</strong>
        </span>
        <span>
          Candidates hired:{' '}
          <strong className="font-semibold tabular-nums text-success">{formatNumber(data.candidatesHired)}</strong>
        </span>
        <span>
          Conversion rate:{' '}
          <strong className="font-semibold tabular-nums text-foreground">{data.conversionRate}%</strong>
        </span>
        <span>
          Pipeline stages:{' '}
          <Link href="/recruitment/pipeline" className="font-semibold tabular-nums text-primary hover:underline">
            {formatNumber(CANDIDATE_STAGES.length)} Kanban stages
          </Link>
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Pipeline funnel by stage</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/recruitment/pipeline">Open pipeline</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {CANDIDATE_STAGES.map((stage) => {
              const count = stageCounts.get(stage) ?? 0;
              const pct = Math.round((count / maxStageCount) * 100);
              return (
                <div key={stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{stage.replaceAll('_', ' ')}</span>
                    <span className="tabular-nums text-muted-foreground">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={
                        stage === 'HIRED'
                          ? 'h-full rounded-full bg-success transition-all'
                          : stage === 'REJECTED'
                            ? 'h-full rounded-full bg-danger/70 transition-all'
                            : 'h-full rounded-full bg-primary transition-all'
                      }
                      style={{ width: `${count > 0 ? Math.max(6, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Requisitions by status</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/recruitment">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.jobsByStatus.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No job requisitions recorded yet.</p>
            ) : (
              data.jobsByStatus.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <StatusBadge status={item.status} />
                  <span className="text-sm font-semibold tabular-nums">{item._count.id}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Upcoming interviews</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/recruitment/interviews">Manage</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.upcomingInterviews.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No upcoming interviews scheduled.</p>
            ) : (
              data.upcomingInterviews.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {item.candidate ? (
                        <Link href={`/recruitment/candidates/${item.candidate.id}`} className="hover:underline">
                          {item.candidate.firstName} {item.candidate.lastName}
                        </Link>
                      ) : (
                        'Candidate'
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.roundName} · {item.jobOpening?.title ?? '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium">{formatDateTime(item.scheduledAt)}</p>
                    <p className="text-2xs text-muted-foreground">{item.mode}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent recruitment activities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.recentActivities.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No recruitment activity recorded yet.
              </p>
            ) : (
              data.recentActivities.map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div>
                      <p className="text-sm font-medium">{act.title}</p>
                      {act.description ? (
                        <p className="text-xs text-muted-foreground">{act.description}</p>
                      ) : null}
                      <p className="text-2xs text-muted-foreground">
                        {act.actor?.email ?? 'System'}
                        {act.candidate ? (
                          <>
                            {' · '}
                            <Link href={`/recruitment/candidates/${act.candidate.id}`} className="text-primary hover:underline">
                              {act.candidate.firstName} {act.candidate.lastName}
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-2xs text-muted-foreground">{relativeTime(act.createdAt)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
