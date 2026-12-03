'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, Input } from '@/components/ui/input';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface OnboardingRow {
  id: string;
  employeeId: string;
  status: string;
  startDate: string;
  probationEndDate?: string | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    employmentStatus: string;
    department?: { name: string };
    designation?: { title: string };
  };
  tasks: Array<{ id: string; title: string; category: string; status: string }>;
}

export default function OnboardingPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'onboarding', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'onboarding', 'UPDATE'));
  const canApprove = Boolean(hasPermission(me, 'onboarding', 'APPROVE'));

  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [startDate, setStartDate] = useState(todayIso());

  const query = useQuery({
    queryKey: ['onboarding'],
    queryFn: async () => (await api.get<OnboardingRow[]>('/onboarding')).data,
  });

  const startMutation = useMutation({
    mutationFn: () => api.post('/onboarding', { employeeId, startDate }),
    onSuccess: () => {
      toast.success('Onboarding checklist initialized');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
    },
    onError: (err) => toast.error('Failed to start onboarding', getErrorMessage(err)),
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      api.patch(`/onboarding/tasks/${taskId}`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
    },
    onError: (err) => toast.error('Update failed', getErrorMessage(err)),
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) => api.post(`/onboarding/${id}/confirm-probation`, {}),
    onSuccess: () => {
      toast.success('Probation confirmed', 'Employee status updated to ACTIVE.');
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => toast.error('Confirmation failed', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Employee Lifecycle"
        title="Onboarding & Probation"
        description="Track new-hire checklists, document collection, asset provisioning, and probation confirmations."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Start onboarding
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState title="No active onboarding workflows" />
      ) : (
        <div className="space-y-4">
          {(query.data ?? []).map((proc) => (
            <Card key={proc.id}>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {proc.employee.firstName} {proc.employee.lastName} ({proc.employee.employeeCode})
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {proc.employee.designation?.title ?? '—'} · {proc.employee.department?.name ?? '—'} · Started {formatDate(proc.startDate)} · Probation ends {formatDate(proc.probationEndDate)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={proc.employee.employmentStatus} />
                  <StatusBadge status={proc.status} />
                  {canApprove && proc.employee.employmentStatus === 'PROBATION' ? (
                    <Button size="sm" variant="outline" onClick={() => confirmMutation.mutate(proc.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Confirm probation
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {proc.tasks.map((task) => {
                  const done = task.status === 'COMPLETED';
                  return (
                    <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                      <label className="flex items-center gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          disabled={!canUpdate}
                          checked={done}
                          onChange={(e) =>
                            toggleTaskMutation.mutate({
                              taskId: task.id,
                              status: e.target.checked ? 'COMPLETED' : 'PENDING',
                            })
                          }
                        />
                        <span className={done ? 'line-through text-muted-foreground' : 'font-medium'}>
                          {task.title}
                        </span>
                      </label>
                      <Badge variant="outline">{task.category}</Badge>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Initialize onboarding checklist</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="Employee" required>
              <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Onboarding start date" required>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!employeeId || startMutation.isPending} onClick={() => startMutation.mutate()}>
              {startMutation.isPending ? 'Starting…' : 'Create checklist'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
