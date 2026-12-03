'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Eye, Pencil, Plus, Star, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { TalentNav } from '@/components/talent/talent-nav';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useCandidateOptions, useEmployeeOptions, useJobOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Interview } from '@/lib/types';
import { INTERVIEW_MODES, INTERVIEW_STATUSES, type PaginationMeta } from '@workforceos/shared';

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function InterviewsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const candidates = useCandidateOptions();
  const employees = useEmployeeOptions();
  const jobs = useJobOptions();

  const canCreate = Boolean(hasPermission(me, 'interviews', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'interviews', 'UPDATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingInterview, setEditingInterview] = useState<Interview | null>(null);
  const [candidateId, setCandidateId] = useState('');
  const [roundName, setRoundName] = useState('Technical Round 1');
  const [scheduledAt, setScheduledAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [mode, setMode] = useState('VIDEO');
  const [locationOrLink, setLocationOrLink] = useState('');
  const [notes, setNotes] = useState('');
  const [panelistIds, setPanelistIds] = useState<string[]>([]);

  const [cancelTarget, setCancelTarget] = useState<Interview | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [fbTarget, setFbTarget] = useState<Interview | null>(null);
  const [fbStatus, setFbStatus] = useState('COMPLETED');
  const [rating, setRating] = useState('4');
  const [technicalScore, setTechnicalScore] = useState('4');
  const [communicationScore, setCommunicationScore] = useState('4');
  const [cultureFitScore, setCultureFitScore] = useState('4');
  const [feedback, setFeedback] = useState('');
  const [recommendation, setRecommendation] = useState('STRONG_HIRE');

  const [viewFeedbackTarget, setViewFeedbackTarget] = useState<Interview | null>(null);

  const query = useQuery({
    queryKey: ['interviews', page, debounced, statusFilter, jobFilter],
    queryFn: async () => {
      const res = await api.get<Interview[]>('/talent/interviews', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: statusFilter || undefined,
        jobOpeningId: jobFilter || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  function openScheduleDialog() {
    setEditingInterview(null);
    setCandidateId('');
    setRoundName('Technical Round 1');
    setScheduledAt('');
    setDurationMinutes('45');
    setMode('VIDEO');
    setLocationOrLink('');
    setNotes('');
    setPanelistIds([]);
    setFormOpen(true);
  }

  function openRescheduleDialog(iv: Interview) {
    setEditingInterview(iv);
    setCandidateId(iv.candidateId);
    setRoundName(iv.roundName);
    setScheduledAt(toLocalDateTimeInput(iv.scheduledAt));
    setDurationMinutes(String(iv.durationMinutes || 45));
    setMode(iv.mode);
    setLocationOrLink(iv.locationOrLink ?? '');
    setNotes(iv.notes ?? '');
    setPanelistIds((iv.panelists ?? []).map((p) => p.employee.id));
    setFormOpen(true);
  }

  function togglePanelist(empId: string) {
    setPanelistIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId],
    );
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    void queryClient.invalidateQueries({ queryKey: ['talent'] });
    void queryClient.invalidateQueries({ queryKey: ['candidates'] });
    void queryClient.invalidateQueries({ queryKey: ['candidate'] });
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        roundName,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: Number(durationMinutes) || 45,
        mode,
        locationOrLink: locationOrLink || undefined,
        notes: notes || undefined,
        panelistEmployeeIds: panelistIds,
      };
      if (editingInterview) {
        return api.patch(`/talent/interviews/${editingInterview.id}`, payload);
      }
      return api.post('/talent/interviews', { ...payload, candidateId });
    },
    onSuccess: () => {
      toast.success(editingInterview ? 'Interview rescheduled / updated' : 'Interview scheduled');
      setFormOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error('Scheduling failed', getErrorMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      api.patch(`/talent/interviews/${cancelTarget!.id}`, {
        status: 'CANCELLED',
        cancelReason,
      }),
    onSuccess: () => {
      toast.success('Interview cancelled');
      setCancelTarget(null);
      setCancelReason('');
      invalidateAll();
    },
    onError: (err) => toast.error('Cancellation failed', getErrorMessage(err)),
  });

  const fbMutation = useMutation({
    mutationFn: () =>
      api.post(`/talent/interviews/${fbTarget!.id}/feedback`, {
        status: fbStatus,
        rating: Number(rating),
        technicalScore: Number(technicalScore),
        communicationScore: Number(communicationScore),
        cultureFitScore: Number(cultureFitScore),
        comments: feedback,
        recommendation,
      }),
    onSuccess: () => {
      toast.success('Interview feedback recorded');
      setFbTarget(null);
      setFeedback('');
      invalidateAll();
    },
    onError: (err) => toast.error('Failed to save feedback', getErrorMessage(err)),
  });

  const columns: Column<Interview>[] = [
    {
      key: 'candidate',
      header: 'Candidate',
      render: (r) => (
        <div>
          {r.candidate ? (
            <Link href={`/recruitment/candidates/${r.candidate.id}`} className="font-medium text-primary hover:underline">
              {r.candidate.firstName} {r.candidate.lastName}
            </Link>
          ) : (
            '—'
          )}
          <p className="text-2xs text-muted-foreground">{r.jobOpening?.title ?? '—'}</p>
        </div>
      ),
    },
    { key: 'roundName', header: 'Round', render: (r) => <span className="font-medium">{r.roundName}</span> },
    {
      key: 'scheduledAt',
      header: 'Scheduled (IST)',
      render: (r) => (
        <div>
          <p>{formatDateTime(r.scheduledAt)}</p>
          <p className="text-2xs text-muted-foreground">
            {r.durationMinutes} min · {r.mode.replaceAll('_', ' ')}
            {r.rescheduledFrom ? ' · Rescheduled' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'locationOrLink',
      header: 'Location / Link',
      render: (r) => <span className="max-w-[180px] truncate block text-xs">{r.locationOrLink || '—'}</span>,
    },
    {
      key: 'panelists',
      header: 'Interviewers',
      render: (r) =>
        (r.panelists ?? []).map((p) => `${p.employee.firstName} ${p.employee.lastName}`).join(', ') || '—',
    },
    { key: 'rating', header: 'Rating', align: 'right', render: (r) => (r.rating ? `${r.rating}/5` : '—') },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex flex-wrap justify-end gap-1">
          {(r.feedbacks ?? []).length > 0 || r.feedback ? (
            <Button size="sm" variant="ghost" onClick={() => setViewFeedbackTarget(r)}>
              <Eye className="h-3.5 w-3.5" /> Notes
            </Button>
          ) : null}
          {canUpdate && r.status === 'SCHEDULED' ? (
            <>
              <Button size="sm" variant="outline" onClick={() => openRescheduleDialog(r)}>
                <Pencil className="h-3.5 w-3.5" /> Reschedule
              </Button>
              <Button size="sm" variant="outline" onClick={() => setFbTarget(r)}>
                <Star className="h-3.5 w-3.5" /> Feedback
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger hover:bg-danger-muted"
                onClick={() => {
                  setCancelTarget(r);
                  setCancelReason('');
                }}
              >
                <XCircle className="h-3.5 w-3.5" /> Cancel
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Interviews"
        description="Coordinate multi-panelist interviews, prevent scheduling overlaps, reschedule rounds, and capture structured feedback."
        actions={
          canCreate ? (
            <Button size="sm" onClick={openScheduleDialog}>
              <Plus className="h-4 w-4" /> Schedule interview
            </Button>
          ) : null
        }
      />

      <TalentNav />

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search candidate, round, job…"
          />
          <EntitySelect
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={INTERVIEW_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
            placeholder="All statuses"
            allowEmpty
            noneLabel="All statuses"
            className="w-40"
          />
          <EntitySelect
            value={jobFilter}
            onValueChange={(v) => {
              setJobFilter(v);
              setPage(1);
            }}
            options={jobs}
            placeholder="All job openings"
            allowEmpty
            noneLabel="All job openings"
            className="w-56"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No interviews scheduled"
        />
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-primary" />
              {editingInterview ? `Reschedule / Edit ${editingInterview.roundName}` : 'Schedule Interview'}
            </DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            {!editingInterview ? (
              <Field label="Candidate" required className="sm:col-span-2">
                <EntitySelect value={candidateId} onValueChange={setCandidateId} options={candidates} placeholder="Select candidate" />
              </Field>
            ) : null}
            <Field label="Round name" required>
              <Input value={roundName} onChange={(e) => setRoundName(e.target.value)} />
            </Field>
            <Field label="Date & time (IST)" required>
              <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </Field>
            <Field label="Duration (minutes)" required>
              <Input type="number" min={15} max={480} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} />
            </Field>
            <Field label="Interview type / Mode">
              <EntitySelect
                value={mode}
                onValueChange={setMode}
                options={INTERVIEW_MODES.map((m) => ({ value: m, label: m.replaceAll('_', ' ') }))}
              />
            </Field>
            <Field label="Meeting link / Room" className="sm:col-span-2">
              <Input value={locationOrLink} onChange={(e) => setLocationOrLink(e.target.value)} placeholder="https://meet.google.com/... or Conf Room 3B" />
            </Field>
            <Field label={`Assign Interviewers (${panelistIds.length} selected)`} className="sm:col-span-2">
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-input bg-surface p-2">
                {employees.map((emp) => (
                  <label key={emp.value} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted">
                    <input
                      type="checkbox"
                      checked={panelistIds.includes(emp.value)}
                      onChange={() => togglePanelist(emp.value)}
                    />
                    <span>{emp.label}</span>
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Instructions / Notes" className="sm:col-span-2">
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Topics to cover, system design focus…"
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button
              disabled={(!editingInterview && !candidateId) || !roundName.trim() || !scheduledAt || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : editingInterview ? 'Save schedule' : 'Schedule interview'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cancel Interview — {cancelTarget?.roundName}</DialogTitle></DialogHeader>
          <Field label="Cancellation Reason" required>
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Candidate requested reschedule / Panelist unavailable"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep Scheduled</Button>
            <Button variant="destructive" disabled={!cancelReason.trim() || cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>
              {cancelMutation.isPending ? 'Cancelling…' : 'Confirm Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(fbTarget)} onOpenChange={(o) => !o && setFbTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Interview Evaluation — {fbTarget?.candidate?.firstName} {fbTarget?.candidate?.lastName}
            </DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            <Field label="Outcome Status">
              <EntitySelect
                value={fbStatus}
                onValueChange={setFbStatus}
                options={[
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'NO_SHOW', label: 'Candidate No-Show' },
                ]}
              />
            </Field>
            <Field label="Overall Rating (1–5)" required>
              <EntitySelect
                value={rating}
                onValueChange={setRating}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Technical Score">
              <EntitySelect
                value={technicalScore}
                onValueChange={setTechnicalScore}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Communication Score">
              <EntitySelect
                value={communicationScore}
                onValueChange={setCommunicationScore}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Culture Fit Score">
              <EntitySelect
                value={cultureFitScore}
                onValueChange={setCultureFitScore}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Recommendation">
              <EntitySelect
                value={recommendation}
                onValueChange={setRecommendation}
                options={['STRONG_HIRE', 'HIRE', 'HOLD', 'NO_HIRE'].map((r) => ({ value: r, label: r.replaceAll('_', ' ') }))}
              />
            </Field>
          </FormGrid>
          <Field label="Evaluation notes" required className="mt-2">
            <textarea
              rows={4}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Strengths, gaps, coding depth, and final recommendation…"
              className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFbTarget(null)}>Cancel</Button>
            <Button disabled={(fbStatus === 'COMPLETED' && !feedback.trim()) || fbMutation.isPending} onClick={() => fbMutation.mutate()}>
              {fbMutation.isPending ? 'Saving…' : 'Submit feedback'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(viewFeedbackTarget)} onOpenChange={(o) => !o && setViewFeedbackTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Feedback History — {viewFeedbackTarget?.roundName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5">
            {(viewFeedbackTarget?.feedbacks ?? []).length === 0 && viewFeedbackTarget?.feedback ? (
              <div className="rounded-lg border border-border p-3 text-sm">
                <p className="font-medium">
                  Rating: {viewFeedbackTarget.rating ?? '—'}/5 · {viewFeedbackTarget.recommendation ?? ''}
                </p>
                <p className="mt-1 text-muted-foreground">{viewFeedbackTarget.feedback}</p>
              </div>
            ) : (
              (viewFeedbackTarget?.feedbacks ?? []).map((fb) => (
                <div key={fb.id} className="rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {fb.interviewer ? `${fb.interviewer.firstName} ${fb.interviewer.lastName}` : fb.submittedBy?.email ?? 'Interviewer'}
                    </span>
                    <StatusBadge status={fb.recommendation} />
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    Overall {fb.rating}/5
                    {fb.technicalScore ? ` · Tech ${fb.technicalScore}/5` : ''}
                    {fb.communicationScore ? ` · Comm ${fb.communicationScore}/5` : ''}
                    {fb.cultureFitScore ? ` · Culture ${fb.cultureFitScore}/5` : ''}
                  </p>
                  <p className="mt-1.5 text-sm text-foreground">{fb.comments}</p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
