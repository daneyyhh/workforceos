'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Plus, Target } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

interface CycleRow {
  id: string;
  name: string;
  cycleType: string;
  startDate: string;
  endDate: string;
  ratingScale?: { name: string; minScore: number; maxScore: number };
  _count?: { goals: number; reviews: number };
}

export default function PerformanceOverviewPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'performance', 'CREATE'));

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [cycleType, setCycleType] = useState('QUARTERLY');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [ratingScaleId, setRatingScaleId] = useState('');

  const cyclesQuery = useQuery({
    queryKey: ['performance', 'cycles'],
    queryFn: async () => (await api.get<CycleRow[]>('/performance/cycles')).data,
  });

  const scalesQuery = useQuery({
    queryKey: ['performance', 'scales'],
    queryFn: async () => (await api.get<Array<{ id: string; name: string }>>('/performance/scales')).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/performance/cycles', { name, cycleType, startDate, endDate, ratingScaleId }),
    onSuccess: () => {
      toast.success('Performance cycle created');
      setOpen(false);
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['performance'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Performance Management"
        title="Appraisal Cycles & Scales"
        description="Configure quarterly/annual review cycles, KPI goals, and ratings."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/performance/goals"><Target className="h-4 w-4" /> Goals</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/performance/reviews"><Award className="h-4 w-4" /> Reviews</Link>
            </Button>
            {canCreate ? (
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" /> New cycle
              </Button>
            ) : null}
          </>
        }
      />

      {cyclesQuery.isLoading ? (
        <Skeleton className="h-52 w-full rounded-xl" />
      ) : cyclesQuery.isError ? (
        <ErrorState message={getErrorMessage(cyclesQuery.error)} onRetry={() => void cyclesQuery.refetch()} />
      ) : (cyclesQuery.data ?? []).length === 0 ? (
        <EmptyState title="No review cycles created" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(cyclesQuery.data ?? []).map((c) => (
            <Card key={c.id}>
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardTitle>{c.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(c.startDate)} → {formatDate(c.endDate)} · Scale: {c.ratingScale?.name ?? 'Default'}
                  </p>
                </div>
                <Badge variant="outline">{c.cycleType}</Badge>
              </CardHeader>
              <CardContent className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>{c._count?.goals ?? 0} Goals</span>
                <span>{c._count?.reviews ?? 0} Reviews</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create performance cycle</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Cycle name" required className="sm:col-span-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Q1 2027 Performance Review" />
            </Field>
            <Field label="Cycle type">
              <EntitySelect
                value={cycleType}
                onValueChange={setCycleType}
                options={[
                  { value: 'QUARTERLY', label: 'Quarterly' },
                  { value: 'ANNUAL', label: 'Annual' },
                ]}
              />
            </Field>
            <Field label="Rating scale" required>
              <EntitySelect
                value={ratingScaleId}
                onValueChange={setRatingScaleId}
                options={(scalesQuery.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                placeholder="Select scale"
              />
            </Field>
            <Field label="Start date" required>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="End date" required>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!name.trim() || !ratingScaleId || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Creating…' : 'Create cycle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
