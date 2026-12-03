'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, MapPin, Users } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TalentNav } from '@/components/talent/talent-nav';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime, relativeTime } from '@/lib/format';
import type { Interview, JobOffer, JobOpening, RecruitmentActivityItem } from '@/lib/types';

interface JobDetailResponse extends JobOpening {
  applications?: Array<{
    id: string;
    stage: string;
    appliedAt: string;
    candidate: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      currentCompany?: string | null;
      totalExperienceYrs?: string | null;
      expectedCtc?: string | null;
    };
  }>;
  interviews?: Interview[];
  offers?: JobOffer[];
  activities?: RecruitmentActivityItem[];
}

export default function JobDetailPage() {
  const params = useParams();
  const id = String(params.id ?? '');

  const query = useQuery({
    queryKey: ['talent', 'job', id],
    queryFn: async () => (await api.get<JobDetailResponse>(`/talent/jobs/${id}`)).data,
    enabled: Boolean(id),
  });

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell space-y-4">
        <TalentNav />
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const job = query.data;

  return (
    <div className="page-shell space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/recruitment">
            <ArrowLeft className="h-4 w-4" /> Back to Job Openings
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow={`${job.code} · ${job.department?.name ?? 'Department'}`}
        title={job.title}
        description={`${job.designation?.title ?? '—'} · ${job.employmentType.replaceAll('_', ' ')} · ${job.openPositions} position(s)`}
        actions={<StatusBadge status={job.status} />}
      />

      <TalentNav />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Requisition Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4" />
                <span>Location: <strong className="text-foreground">{job.location}</strong></span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <CalendarDays className="h-4 w-4" />
                <span>Deadline: <strong className="text-foreground">{formatDate(job.applicationDeadline)}</strong></span>
              </div>
              <div className="text-muted-foreground">
                CTC Range:{' '}
                <strong className="text-foreground">
                  {job.salaryRangeMin || job.salaryRangeMax
                    ? `${formatCurrency(job.salaryRangeMin, { compact: true })} – ${formatCurrency(job.salaryRangeMax, { compact: true })}`
                    : 'Not specified'}
                </strong>
              </div>
              <div className="text-muted-foreground">
                Experience:{' '}
                <strong className="text-foreground">
                  {job.experienceMinYrs || job.experienceMaxYrs
                    ? `${job.experienceMinYrs ?? 0} – ${job.experienceMaxYrs ?? 'Any'} yrs`
                    : 'Not specified'}
                </strong>
              </div>
            </div>

            {job.qualifications ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Qualifications</p>
                <p className="mt-1 whitespace-pre-line text-foreground">{job.qualifications}</p>
              </div>
            ) : null}

            {(job.skills ?? []).length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Required Skills</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(job.skills ?? []).map((s) => (
                    <Badge key={s} variant="secondary">{s}</Badge>
                  ))}
                </div>
              </div>
            ) : null}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Description</p>
              <p className="mt-1 whitespace-pre-line text-foreground">{job.description}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Requirements</p>
              <p className="mt-1 whitespace-pre-line text-foreground">{job.requirements}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Requisition Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(job.activities ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">No activities yet.</p>
            ) : (
              (job.activities ?? []).map((act) => (
                <div key={act.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                  <p className="font-medium text-foreground">{act.title}</p>
                  {act.description ? <p className="text-muted-foreground">{act.description}</p> : null}
                  <p className="mt-0.5 text-2xs text-muted-foreground">
                    {act.actor?.email ?? 'System'} · {relativeTime(act.createdAt)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Applicants ({job.applications?.length ?? 0})
          </CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/recruitment/pipeline">View in Pipeline</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {(job.applications ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No applicants assigned to this job yet.</p>
          ) : (
            (job.applications ?? []).map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5"
              >
                <div>
                  <Link
                    href={`/recruitment/candidates/${app.candidate.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {app.candidate.firstName} {app.candidate.lastName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {app.candidate.email} · {app.candidate.currentCompany ?? '—'} · Applied {formatDate(app.appliedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={app.stage} />
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/recruitment/candidates/${app.candidate.id}`}>Profile</Link>
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {(job.interviews ?? []).length > 0 ? (
        <Card>
          <CardHeader><CardTitle>Scheduled & Completed Interviews</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(job.interviews ?? []).map((iv) => (
              <div key={iv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">
                    {iv.roundName} — {iv.candidate?.firstName} {iv.candidate?.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(iv.scheduledAt)} · {iv.mode}
                  </p>
                </div>
                <StatusBadge status={iv.status} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
