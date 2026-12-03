'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { useCycleOptions, useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface GoalRow {
  id: string;
  title: string;
  kpiMetric: string;
  targetValue: string;
  weightage: string;
  progressPct: number;
  status: string;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
  cycle: { id: string; name: string };
}

export default function GoalsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const cycles = useCycleOptions();
  const canCreate = Boolean(hasPermission(me, 'performance', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'performance', 'UPDATE'));

  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [cycleId, setCycleId] = useState('');
  const [title, setTitle] = useState('');
  const [kpiMetric, setKpiMetric] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [weightage, setWeightage] = useState('25');

  const query = useQuery({
    queryKey: ['performance', 'goals'],
    queryFn: async () => (await api.get<GoalRow[]>('/performance/goals')).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/performance/goals', {
        employeeId: employeeId || me?.employee?.id,
        cycleId,
        title,
        kpiMetric,
        targetValue,
        weightage: Number(weightage),
      }),
    onSuccess: () => {
      toast.success('Goal created');
      setOpen(false);
      setTitle('');
      setKpiMetric('');
      setTargetValue('');
      void queryClient.invalidateQueries({ queryKey: ['performance', 'goals'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const progressMutation = useMutation({
    mutationFn: ({ id, progressPct }: { id: string; progressPct: number }) =>
      api.patch(`/performance/goals/${id}`, {
        progressPct,
        status: progressPct >= 100 ? 'COMPLETED' : 'ON_TRACK',
      }),
    onSuccess: () => {
      toast.success('Progress updated');
      void queryClient.invalidateQueries({ queryKey: ['performance', 'goals'] });
    },
    onError: (err) => toast.error('Update failed', getErrorMessage(err)),
  });

  const columns: Column<GoalRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    {
      key: 'title',
      header: 'Goal & KPI',
      render: (r) => (
        <div>
          <p className="font-medium">{r.title}</p>
          <p className="text-2xs text-muted-foreground">{r.kpiMetric} · Target: {r.targetValue}</p>
        </div>
      ),
    },
    { key: 'cycle', header: 'Cycle', render: (r) => r.cycle.name },
    { key: 'weightage', header: 'Weight', align: 'right', render: (r) => `${Number(r.weightage)}%` },
    { key: 'progressPct', header: 'Progress', align: 'right', render: (r) => `${r.progressPct}%` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        canUpdate && r.progressPct < 100 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => progressMutation.mutate({ id: r.id, progressPct: Math.min(100, r.progressPct + 25) })}
          >
            +25%
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Performance Management"
        title="Goals & KPIs"
        description="Track measurable objectives, key results, and cycle progress."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> New goal
            </Button>
          ) : null
        }
      />

      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No goals configured"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create KPI goal</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Employee" required>
              <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Review cycle" required>
              <EntitySelect value={cycleId} onValueChange={setCycleId} options={cycles} placeholder="Select cycle" />
            </Field>
            <Field label="Goal title" required className="sm:col-span-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Improve API p95 latency" />
            </Field>
            <Field label="KPI metric" required>
              <Input value={kpiMetric} onChange={(e) => setKpiMetric(e.target.value)} placeholder="p95 response time" />
            </Field>
            <Field label="Target value" required>
              <Input value={targetValue} onChange={(e) => setTargetValue(e.target.value)} placeholder="< 120ms" />
            </Field>
            <Field label="Weightage (%)">
              <Input type="number" min={1} max={100} value={weightage} onChange={(e) => setWeightage(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!cycleId || !title || !kpiMetric || !targetValue || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Saving…' : 'Create goal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
