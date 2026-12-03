'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Briefcase, Eye, Pencil, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { TalentNav } from '@/components/talent/talent-nav';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useDepartmentOptions, useDesignationOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { JobOpening, TalentDashboardData } from '@/lib/types';
import { EMPLOYMENT_TYPES, JOB_OPENING_STATUSES, type PaginationMeta } from '@workforceos/shared';

interface JobFormState {
  code: string;
  title: string;
  departmentId: string;
  designationId: string;
  employmentType: string;
  openPositions: string;
  location: string;
  salaryRangeMin: string;
  salaryRangeMax: string;
  experienceMinYrs: string;
  experienceMaxYrs: string;
  applicationDeadline: string;
  status: string;
  qualifications: string;
  skillsText: string;
  description: string;
  requirements: string;
}

const EMPTY_FORM: JobFormState = {
  code: '',
  title: '',
  departmentId: '',
  designationId: '',
  employmentType: 'FULL_TIME',
  openPositions: '1',
  location: 'Bengaluru (Hybrid)',
  salaryRangeMin: '',
  salaryRangeMax: '',
  experienceMinYrs: '',
  experienceMaxYrs: '',
  applicationDeadline: '',
  status: 'OPEN',
  qualifications: '',
  skillsText: '',
  description: '',
  requirements: '',
};

export default function RecruitmentJobsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useDepartmentOptions();
  const designations = useDesignationOptions();

  const canCreate = Boolean(hasPermission(me, 'recruitment', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'recruitment', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'recruitment', 'DELETE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobOpening | null>(null);
  const [form, setForm] = useState<JobFormState>(EMPTY_FORM);
  const [archiveTarget, setArchiveTarget] = useState<JobOpening | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['talent', 'dashboard'],
    queryFn: async () => (await api.get<TalentDashboardData>('/talent/dashboard')).data,
  });

  const jobsQuery = useQuery({
    queryKey: ['talent', 'jobs', page, debounced, statusFilter, departmentFilter, employmentTypeFilter, sortBy, sortOrder],
    queryFn: async () => {
      const res = await api.get<JobOpening[]>('/talent/jobs', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: statusFilter || undefined,
        departmentId: departmentFilter || undefined,
        employmentType: employmentTypeFilter || undefined,
        sortBy,
        sortOrder,
        includeArchived: statusFilter === 'ARCHIVED' ? 'true' : undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  function openCreate() {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }

  function openEdit(job: JobOpening) {
    setEditingJob(job);
    setForm({
      code: job.code,
      title: job.title,
      departmentId: job.departmentId,
      designationId: job.designationId,
      employmentType: job.employmentType,
      openPositions: String(job.openPositions),
      location: job.location,
      salaryRangeMin: job.salaryRangeMin ? String(Math.round(Number(job.salaryRangeMin))) : '',
      salaryRangeMax: job.salaryRangeMax ? String(Math.round(Number(job.salaryRangeMax))) : '',
      experienceMinYrs: job.experienceMinYrs ? String(Number(job.experienceMinYrs)) : '',
      experienceMaxYrs: job.experienceMaxYrs ? String(Number(job.experienceMaxYrs)) : '',
      applicationDeadline: job.applicationDeadline ? job.applicationDeadline.slice(0, 10) : '',
      status: job.status,
      qualifications: job.qualifications ?? '',
      skillsText: (job.skills ?? []).join(', '),
      description: job.description ?? '',
      requirements: job.requirements ?? '',
    });
    setDialogOpen(true);
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['talent'] });
    void queryClient.invalidateQueries({ queryKey: ['recruitment'] });
    void queryClient.invalidateQueries({ queryKey: ['options', 'jobs'] });
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const skills = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingJob) {
        return api.patch(`/talent/jobs/${editingJob.id}`, {
          title: form.title,
          departmentId: form.departmentId,
          designationId: form.designationId,
          employmentType: form.employmentType,
          openPositions: Number(form.openPositions) || 1,
          location: form.location,
          salaryRangeMin: form.salaryRangeMin || null,
          salaryRangeMax: form.salaryRangeMax || null,
          experienceMinYrs: form.experienceMinYrs || null,
          experienceMaxYrs: form.experienceMaxYrs || null,
          applicationDeadline: form.applicationDeadline || null,
          status: form.status,
          qualifications: form.qualifications || null,
          skills,
          description: form.description,
          requirements: form.requirements,
        });
      }

      return api.post('/talent/jobs', {
        code: form.code.trim() || undefined,
        title: form.title,
        departmentId: form.departmentId,
        designationId: form.designationId,
        employmentType: form.employmentType,
        openPositions: Number(form.openPositions) || 1,
        location: form.location,
        salaryRangeMin: form.salaryRangeMin || undefined,
        salaryRangeMax: form.salaryRangeMax || undefined,
        experienceMinYrs: form.experienceMinYrs || undefined,
        experienceMaxYrs: form.experienceMaxYrs || undefined,
        applicationDeadline: form.applicationDeadline || undefined,
        status: form.status,
        qualifications: form.qualifications || undefined,
        skills,
        description: form.description,
        requirements: form.requirements,
      });
    },
    onSuccess: () => {
      toast.success(editingJob ? 'Job opening updated' : 'Job opening created');
      setDialogOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/talent/jobs/${id}`, { status }),
    onSuccess: () => {
      toast.success('Job status updated');
      invalidateAll();
    },
    onError: (err) => toast.error('Status update failed', getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/talent/jobs/${id}`),
    onSuccess: () => {
      toast.success('Job opening archived');
      setArchiveTarget(null);
      invalidateAll();
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err)),
  });

  const summary = summaryQuery.data;

  const columns: Column<JobOpening>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (r) => (
        <Link href={`/recruitment/jobs/${r.id}`} className="font-mono text-xs font-medium text-primary hover:underline">
          {r.code}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Role & Department',
      render: (r) => (
        <div className="space-y-1">
          <Link href={`/recruitment/jobs/${r.id}`} className="font-medium hover:text-primary hover:underline">
            {r.title}
          </Link>
          <p className="text-2xs text-muted-foreground">
            {r.department?.name ?? '—'} · {r.designation?.title ?? '—'} · {r.location} · {r.employmentType.replaceAll('_', ' ')}
          </p>
          {(r.skills ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {(r.skills ?? []).slice(0, 4).map((skill) => (
                <Badge key={skill} variant="outline" className="text-[10px]">
                  {skill}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      ),
    },
    { key: 'openPositions', header: 'Vacancies', align: 'right' },
    {
      key: 'candidates',
      header: 'Applicants',
      align: 'right',
      render: (r) => r._count?.applications ?? r._count?.candidates ?? 0,
    },
    {
      key: 'range',
      header: 'CTC range',
      render: (r) =>
        r.salaryRangeMin || r.salaryRangeMax
          ? `${formatCurrency(r.salaryRangeMin, { compact: true })} – ${formatCurrency(r.salaryRangeMax, { compact: true })}`
          : '—',
    },
    {
      key: 'applicationDeadline',
      header: 'Deadline',
      render: (r) => formatDate(r.applicationDeadline),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Button asChild variant="ghost" size="icon-sm" aria-label={`View ${r.title}`}>
            <Link href={`/recruitment/jobs/${r.id}`}>
              <Eye className="h-3.5 w-3.5" />
            </Link>
          </Button>
          {canUpdate ? (
            <>
              <Button variant="ghost" size="icon-sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.title}`}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <EntitySelect
                value={r.status}
                onValueChange={(nextStatus) => statusMutation.mutate({ id: r.id, status: nextStatus })}
                options={JOB_OPENING_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
                className="h-8 w-28 text-xs"
              />
            </>
          ) : null}
          {canDelete && r.status !== 'ARCHIVED' ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-danger hover:bg-danger-muted"
              onClick={() => setArchiveTarget(r)}
              aria-label={`Archive ${r.title}`}
            >
              <Archive className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const formInvalid =
    !form.title.trim() ||
    !form.departmentId ||
    !form.designationId ||
    !form.location.trim() ||
    !form.description.trim() ||
    !form.requirements.trim();

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Job Openings"
        description="Manage job requisitions, required skills, deadlines, and hiring pipelines."
        actions={
          canCreate ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New job opening
            </Button>
          ) : null
        }
      />

      <TalentNav />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Open requisitions" value={summary?.activeJobOpenings ?? 0} icon={Briefcase} accent="primary" />
        <StatCard
          label="Total candidates"
          value={summary?.totalCandidates ?? 0}
          icon={Users}
          href="/recruitment/candidates"
        />
        <StatCard
          label="Interviews scheduled"
          value={summary?.interviewsScheduled ?? 0}
          accent="warning"
          href="/recruitment/interviews"
        />
        <StatCard
          label="Total hired"
          value={summary?.candidatesHired ?? 0}
          hint={summary ? `${summary.conversionRate}% conversion` : undefined}
          accent="success"
        />
      </div>

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search job title, code, location…"
          />
          <EntitySelect
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={JOB_OPENING_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
            placeholder="All statuses"
            allowEmpty
            noneLabel="Active & closed"
            className="w-40"
          />
          <EntitySelect
            value={departmentFilter}
            onValueChange={(v) => {
              setDepartmentFilter(v);
              setPage(1);
            }}
            options={departments}
            placeholder="All departments"
            allowEmpty
            noneLabel="All departments"
            className="w-48"
          />
          <EntitySelect
            value={employmentTypeFilter}
            onValueChange={(v) => {
              setEmploymentTypeFilter(v);
              setPage(1);
            }}
            options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t.replaceAll('_', ' ') }))}
            placeholder="All types"
            allowEmpty
            noneLabel="All types"
            className="w-36"
          />
          <EntitySelect
            value={`${sortBy}:${sortOrder}`}
            onValueChange={(v) => {
              const [col, dir] = v.split(':');
              setSortBy(col);
              setSortOrder((dir as 'asc' | 'desc') || 'desc');
            }}
            options={[
              { value: 'createdAt:desc', label: 'Newest first' },
              { value: 'title:asc', label: 'Title A–Z' },
              { value: 'openPositions:desc', label: 'Most vacancies' },
              { value: 'applicationDeadline:asc', label: 'Soonest deadline' },
            ]}
            className="w-40"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={jobsQuery.data?.rows ?? []}
          loading={jobsQuery.isLoading}
          error={jobsQuery.isError ? getErrorMessage(jobsQuery.error) : null}
          onRetry={() => void jobsQuery.refetch()}
          meta={jobsQuery.data?.meta}
          onPageChange={setPage}
          emptyTitle="No job openings found"
        />
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingJob ? `Edit Job Opening (${editingJob.code})` : 'Create Job Opening'}</DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            {!editingJob ? (
              <Field label="Requisition Code (auto if blank)">
                <Input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="JOB-2026-002"
                />
              </Field>
            ) : (
              <Field label="Requisition Code">
                <Input value={form.code} disabled />
              </Field>
            )}
            <Field label="Status" required>
              <EntitySelect
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v })}
                options={JOB_OPENING_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
              />
            </Field>
            <Field label="Job Title" required className="sm:col-span-2">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Staff Backend Engineer"
              />
            </Field>
            <Field label="Department" required>
              <EntitySelect
                value={form.departmentId}
                onValueChange={(v) => setForm({ ...form, departmentId: v })}
                options={departments}
                placeholder="Select department"
              />
            </Field>
            <Field label="Designation" required>
              <EntitySelect
                value={form.designationId}
                onValueChange={(v) => setForm({ ...form, designationId: v })}
                options={designations}
                placeholder="Select designation"
              />
            </Field>
            <Field label="Employment Type" required>
              <EntitySelect
                value={form.employmentType}
                onValueChange={(v) => setForm({ ...form, employmentType: v })}
                options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t.replaceAll('_', ' ') }))}
              />
            </Field>
            <Field label="Location" required>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </Field>
            <Field label="Open Positions" required>
              <Input
                type="number"
                min={1}
                value={form.openPositions}
                onChange={(e) => setForm({ ...form, openPositions: e.target.value })}
              />
            </Field>
            <Field label="Application Deadline">
              <Input
                type="date"
                value={form.applicationDeadline}
                onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })}
              />
            </Field>
            <Field label="Min CTC (INR)">
              <Input
                type="number"
                value={form.salaryRangeMin}
                onChange={(e) => setForm({ ...form, salaryRangeMin: e.target.value })}
                placeholder="1500000"
              />
            </Field>
            <Field label="Max CTC (INR)">
              <Input
                type="number"
                value={form.salaryRangeMax}
                onChange={(e) => setForm({ ...form, salaryRangeMax: e.target.value })}
                placeholder="2400000"
              />
            </Field>
            <Field label="Min Experience (Years)">
              <Input
                type="number"
                step="0.5"
                min={0}
                value={form.experienceMinYrs}
                onChange={(e) => setForm({ ...form, experienceMinYrs: e.target.value })}
                placeholder="3"
              />
            </Field>
            <Field label="Max Experience (Years)">
              <Input
                type="number"
                step="0.5"
                min={0}
                value={form.experienceMaxYrs}
                onChange={(e) => setForm({ ...form, experienceMaxYrs: e.target.value })}
                placeholder="7"
              />
            </Field>
            <Field label="Required Qualifications" className="sm:col-span-2">
              <Input
                value={form.qualifications}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                placeholder="B.E./B.Tech in Computer Science or equivalent"
              />
            </Field>
            <Field label="Required Skills (comma-separated)" className="sm:col-span-2">
              <Input
                value={form.skillsText}
                onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
                placeholder="TypeScript, NestJS, React, PostgreSQL"
              />
            </Field>
            <Field label="Job Description" required className="sm:col-span-2">
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
            <Field label="Requirements" required className="sm:col-span-2">
              <textarea
                rows={3}
                value={form.requirements}
                onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button disabled={formInvalid || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Saving…' : editingJob ? 'Save changes' : 'Create job opening'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        title={`Archive ${archiveTarget?.title ?? 'job opening'}?`}
        description="Archived requisitions are hidden from active listings while preserving historical candidates, interviews, and offers."
        confirmLabel="Archive requisition"
        destructive
        onConfirm={async () => {
          if (archiveTarget) await archiveMutation.mutateAsync(archiveTarget.id);
        }}
      />
    </div>
  );
}
