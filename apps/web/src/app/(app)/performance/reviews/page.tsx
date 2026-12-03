'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardEdit, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { useCycleOptions, useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { PaginationMeta } from '@workforceos/shared';

interface ReviewRow {
  id: string;
  employeeId: string;
  reviewerId: string;
  status: string;
  selfRating?: string | null;
  managerRating?: string | null;
  finalRating?: string | null;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
  reviewer: { id: string; firstName: string; lastName: string };
  cycle: { id: string; name: string };
}

export default function PerformanceReviewsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const cycles = useCycleOptions();

  const canCreate = Boolean(hasPermission(me, 'performance', 'CREATE'));
  const canApprove = Boolean(hasPermission(me, 'performance', 'APPROVE'));

  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [cycleId, setCycleId] = useState('');

  const [selfTarget, setSelfTarget] = useState<ReviewRow | null>(null);
  const [selfText, setSelfText] = useState('');
  const [selfRating, setSelfRating] = useState('4');

  const [mgrTarget, setMgrTarget] = useState<ReviewRow | null>(null);
  const [mgrText, setMgrText] = useState('');
  const [mgrRating, setMgrRating] = useState('4');
  const [devPlan, setDevPlan] = useState('');
  const [confidentialNotes, setConfidentialNotes] = useState('');

  const query = useQuery({
    queryKey: ['performance', 'reviews', page],
    queryFn: async () => {
      const res = await api.get<ReviewRow[]>('/performance/reviews', { page, limit: 20 });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/performance/reviews', { employeeId, reviewerId, cycleId }),
    onSuccess: () => {
      toast.success('Review initiated');
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['performance', 'reviews'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const selfMutation = useMutation({
    mutationFn: () =>
      api.post(`/performance/reviews/${selfTarget!.id}/self-assessment`, {
        selfAssessment: selfText,
        selfRating: Number(selfRating),
      }),
    onSuccess: () => {
      toast.success('Self-assessment submitted');
      setSelfTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['performance', 'reviews'] });
    },
    onError: (err) => toast.error('Submission failed', getErrorMessage(err)),
  });

  const mgrMutation = useMutation({
    mutationFn: () =>
      api.post(`/performance/reviews/${mgrTarget!.id}/manager-review`, {
        managerReview: mgrText,
        managerRating: Number(mgrRating),
        developmentPlan: devPlan || undefined,
        confidentialNotes: confidentialNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Manager review saved');
      setMgrTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['performance', 'reviews'] });
    },
    onError: (err) => toast.error('Submission failed', getErrorMessage(err)),
  });

  const finalizeMutation = useMutation({
    mutationFn: (id: string) => api.post(`/performance/reviews/${id}/finalize`, {}),
    onSuccess: () => {
      toast.success('Performance review finalized');
      void queryClient.invalidateQueries({ queryKey: ['performance', 'reviews'] });
    },
    onError: (err) => toast.error('Finalization failed', getErrorMessage(err)),
  });

  const columns: Column<ReviewRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'cycle', header: 'Cycle', render: (r) => r.cycle.name },
    { key: 'reviewer', header: 'Reviewer', render: (r) => `${r.reviewer.firstName} ${r.reviewer.lastName}` },
    { key: 'self', header: 'Self', align: 'right', render: (r) => r.selfRating ?? '—' },
    { key: 'mgr', header: 'Manager', align: 'right', render: (r) => r.managerRating ?? '—' },
    { key: 'final', header: 'Final', align: 'right', render: (r) => <span className="font-semibold">{r.finalRating ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {r.employeeId === me?.employee?.id && ['DRAFT', 'SELF_SUBMITTED'].includes(r.status) ? (
            <Button size="sm" variant="outline" onClick={() => setSelfTarget(r)}>
              <ClipboardEdit className="h-3.5 w-3.5" /> Self review
            </Button>
          ) : null}
          {r.reviewerId === me?.employee?.id && r.status !== 'COMPLETED' ? (
            <Button size="sm" variant="outline" onClick={() => setMgrTarget(r)}>
              Manager review
            </Button>
          ) : null}
          {canApprove && r.status === 'MANAGER_REVIEWED' ? (
            <Button size="sm" onClick={() => finalizeMutation.mutate(r.id)}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Finalize
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Performance Management"
        title="Appraisal Reviews"
        description="Self-assessments, manager reviews, confidential HR notes, and final ratings."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Initiate review
            </Button>
          ) : null
        }
      />

      <Card>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No performance reviews initiated"
        />
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Initiate performance review</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Employee" required><EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Select employee" /></Field>
            <Field label="Reviewer (Manager)" required><EntitySelect value={reviewerId} onValueChange={setReviewerId} options={employees} placeholder="Select reviewer" /></Field>
            <Field label="Cycle" required><EntitySelect value={cycleId} onValueChange={setCycleId} options={cycles} placeholder="Select cycle" /></Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!employeeId || !reviewerId || !cycleId || createMutation.isPending} onClick={() => createMutation.mutate()}>
              Initiate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selfTarget)} onOpenChange={(o) => !o && setSelfTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Employee Self-Assessment</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="Self Rating (1–5)" required>
              <EntitySelect
                value={selfRating}
                onValueChange={setSelfRating}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Achievements & reflection" required>
              <textarea
                rows={4}
                value={selfText}
                onChange={(e) => setSelfText(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelfTarget(null)}>Cancel</Button>
            <Button disabled={!selfText.trim() || selfMutation.isPending} onClick={() => selfMutation.mutate()}>
              Submit self-assessment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(mgrTarget)} onOpenChange={(o) => !o && setMgrTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Manager Review</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="Manager Rating (1–5)" required>
              <EntitySelect
                value={mgrRating}
                onValueChange={setMgrRating}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Review feedback" required>
              <textarea
                rows={3}
                value={mgrText}
                onChange={(e) => setMgrText(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
            <Field label="Development plan">
              <textarea
                rows={2}
                value={devPlan}
                onChange={(e) => setDevPlan(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
            <Field label="Confidential HR notes (hidden from employee)">
              <textarea
                rows={2}
                value={confidentialNotes}
                onChange={(e) => setConfidentialNotes(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMgrTarget(null)}>Cancel</Button>
            <Button disabled={!mgrText.trim() || mgrMutation.isPending} onClick={() => mgrMutation.mutate()}>
              Submit manager review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
