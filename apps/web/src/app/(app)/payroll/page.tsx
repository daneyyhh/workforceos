'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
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
import { formatCurrency, formatDate, monthName } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { PayrollRun } from '@/lib/types';

export default function PayrollRunsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canProcess = Boolean(hasPermission(me, 'payroll', 'PROCESS'));

  const now = new Date();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [notes, setNotes] = useState('');

  const query = useQuery({
    queryKey: ['payroll', 'runs'],
    queryFn: async () => (await api.get<PayrollRun[]>('/payroll/runs')).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/payroll/runs', { month: Number(month), year: Number(year), notes: notes || undefined }),
    onSuccess: () => {
      toast.success('Payroll period created');
      setOpen(false);
      setNotes('');
      void queryClient.invalidateQueries({ queryKey: ['payroll', 'runs'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const runs = query.data ?? [];
  const totalPaid = runs
    .filter((r) => ['FINALIZED', 'PAID'].includes(r.status))
    .reduce((acc, r) => acc + Number(r.totalNetPay), 0);

  const columns: Column<PayrollRun>[] = [
    {
      key: 'period',
      header: 'Pay period',
      render: (r) => (
        <Link href={`/payroll/runs/${r.id}`} className="font-medium text-primary hover:underline">
          {monthName(r.month)} {r.year}
        </Link>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'totalEmployees', header: 'Employees', align: 'right', hideOnMobile: true },
    { key: 'totalGross', header: 'Gross earnings', align: 'right', hideOnMobile: true, render: (r) => formatCurrency(r.totalGross) },
    { key: 'totalDeductions', header: 'Deductions', align: 'right', hideOnMobile: true, render: (r) => formatCurrency(r.totalDeductions) },
    { key: 'totalNetPay', header: 'Net payable', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.totalNetPay)}</span> },
    { key: 'finalizedAt', header: 'Finalized', hideOnMobile: true, render: (r) => formatDate(r.finalizedAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button asChild variant="ghost" size="sm">
          <Link href={`/payroll/runs/${r.id}`}>
            Open <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Payroll & Compensation"
        title="Payroll Runs"
        description="Decimal-exact Indian payroll processing with statutory EPF, ESI, Professional Tax, TDS, and locked payslips."
        subnav={[
          { label: 'Payroll Runs', href: '/payroll', active: true },
          { label: 'Structures', href: '/payroll/structures' },
          { label: 'Statutory rules', href: '/payroll/statutory' },
          { label: 'Payslips', href: '/payroll/payslips' },
        ]}
        actions={
          canProcess ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> New payroll run
            </Button>
          ) : null
        }
      />

      <div className="kpi-band grid-cols-1 sm:grid-cols-3">
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Payroll runs</p>
          <p className="type-metric mt-2">{runs.length}</p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Finalized / Paid net</p>
          <p className="type-metric mt-2 text-success">{formatCurrency(totalPaid)}</p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Latest status</p>
          <p className="type-metric mt-2">{runs[0]?.status ?? '—'}</p>
        </div>
      </div>

      <Card>
        <DataTable
          columns={columns}
          rows={runs}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No payroll runs created yet"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create payroll run</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Month" required>
              <EntitySelect
                value={month}
                onValueChange={setMonth}
                options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1) }))}
              />
            </Field>
            <Field label="Year" required>
              <EntitySelect
                value={year}
                onValueChange={setYear}
                options={['2025', '2026', '2027'].map((y) => ({ value: y, label: y }))}
              />
            </Field>
          </FormGrid>
          <Field label="Notes" className="mt-2">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Monthly payroll cycle" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Creating…' : 'Create run'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
