'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calculator, CheckCircle2, CreditCard, Download, Lock, Plus, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob, formatCurrency, monthName } from '@/lib/format';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface Breakdown {
  id: string;
  componentCode: string;
  componentName: string;
  type: 'EARNING' | 'DEDUCTION';
  amount: string;
  formulaNote?: string | null;
}

interface RunItem {
  id: string;
  employeeId: string;
  paidDays: string;
  workingDaysInPeriod: string;
  unpaidLeaveDays: string;
  overtimeHours: string;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  paymentStatus: string;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department?: { name: string };
    designation?: { title: string };
  };
  breakdowns: Breakdown[];
  payslip?: { id: string; payslipNumber: string } | null;
}

interface RunDetails {
  id: string;
  month: number;
  year: number;
  revision?: number;
  status: string;
  isLocked: boolean;
  reversalReason?: string | null;
  reversedAt?: string | null;
  totalEmployees: number;
  totalGross: string;
  totalDeductions: string;
  totalNetPay: string;
  items: RunItem[];
}

export default function PayrollRunDetailPage() {
  const params = useParams();
  const id = String(params.id ?? '');
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canProcess = Boolean(hasPermission(me, 'payroll', 'PROCESS'));
  const canApprove = Boolean(hasPermission(me, 'payroll', 'APPROVE'));
  const canFinalize = Boolean(hasPermission(me, 'payroll', 'FINALIZE'));

  const [selectedItem, setSelectedItem] = useState<RunItem | null>(null);
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjEmpId, setAdjEmpId] = useState('');
  const [adjType, setAdjType] = useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [adjLabel, setAdjLabel] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [paidOpen, setPaidOpen] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reversalReason, setReversalReason] = useState('');

  const query = useQuery({
    queryKey: ['payroll', 'run', id],
    queryFn: async () => (await api.get<RunDetails>(`/payroll/runs/${id}`)).data,
    enabled: Boolean(id),
  });

  const actionMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => api.post(path, body ?? {}),
    onSuccess: () => {
      toast.success('Payroll run updated');
      setPaidOpen(false);
      setReverseOpen(false);
      setReversalReason('');
      void queryClient.invalidateQueries({ queryKey: ['payroll'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const adjMutation = useMutation({
    mutationFn: () =>
      api.post(`/payroll/runs/${id}/adjustments`, {
        employeeId: adjEmpId,
        type: adjType,
        label: adjLabel,
        amount: adjAmount,
        reason: adjReason,
      }),
    onSuccess: () => {
      toast.success('Adjustment added', 'Recalculate payroll to reflect this adjustment.');
      setAdjOpen(false);
      setAdjLabel('');
      setAdjAmount('');
      setAdjReason('');
      void queryClient.invalidateQueries({ queryKey: ['payroll', 'run', id] });
    },
    onError: (err) => toast.error('Failed to add adjustment', getErrorMessage(err)),
  });

  async function downloadPayslip(payslipId: string, payslipNumber: string) {
    try {
      const blob = await api.blob(`/payroll/payslips/${payslipId}/pdf`);
      downloadBlob(blob, `${payslipNumber}.pdf`);
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell">
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const run = query.data;

  const columns: Column<RunItem>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <p className="font-medium">{r.employee.firstName} {r.employee.lastName}</p>
          <p className="text-2xs text-muted-foreground">{r.employee.employeeCode} · {r.employee.department?.name ?? '—'}</p>
        </div>
      ),
    },
    { key: 'days', header: 'Paid days', align: 'right', render: (r) => `${Number(r.paidDays)} / ${Number(r.workingDaysInPeriod)}` },
    { key: 'gross', header: 'Gross', align: 'right', render: (r) => formatCurrency(r.grossEarnings) },
    { key: 'deductions', header: 'Deductions', align: 'right', render: (r) => formatCurrency(r.totalDeductions) },
    { key: 'net', header: 'Net salary', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.netSalary)}</span> },
    { key: 'paymentStatus', header: 'Payment', render: (r) => <StatusBadge status={r.paymentStatus} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => setSelectedItem(r)}>Breakdown</Button>
          {r.payslip ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void downloadPayslip(r.payslip!.id, r.payslip!.payslipNumber)}
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/payroll"><ArrowLeft className="h-3.5 w-3.5" /> Payroll runs</Link>
        </Button>
        <StatusBadge status={run.status} />
      </div>

      <PageHeader
        eyebrow="Payroll Cycle"
        title={`${monthName(run.month)} ${run.year}`}
        description={run.isLocked ? 'Payroll is finalized and locked against modification.' : 'Calculate preview, add adjustments, approve, and finalize.'}
        actions={
          <div className="flex flex-wrap gap-2">
            {!run.isLocked && canProcess ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setAdjOpen(true)}>
                  <Plus className="h-4 w-4" /> Adjustment
                </Button>
                <Button
                  size="sm"
                  disabled={actionMutation.isPending}
                  onClick={() => actionMutation.mutate({ path: `/payroll/runs/${id}/calculate` })}
                >
                  <Calculator className="h-4 w-4" /> Calculate / Preview
                </Button>
              </>
            ) : null}
            {run.status === 'PREVIEWED' && canApprove ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={actionMutation.isPending}
                onClick={() => actionMutation.mutate({ path: `/payroll/runs/${id}/approve` })}
              >
                <CheckCircle2 className="h-4 w-4" /> Approve
              </Button>
            ) : null}
            {run.status === 'APPROVED' && canFinalize ? (
              <Button size="sm" onClick={() => setFinalizeOpen(true)}>
                <Lock className="h-4 w-4" /> Finalize & Generate Payslips
              </Button>
            ) : null}
            {run.status === 'FINALIZED' && canProcess ? (
              <Button size="sm" onClick={() => setPaidOpen(true)}>
                <CreditCard className="h-4 w-4" /> Mark paid
              </Button>
            ) : null}
            {(run.status === 'FINALIZED' || run.status === 'PAID') && canFinalize ? (
              <Button variant="outline" size="sm" className="text-danger" onClick={() => setReverseOpen(true)}>
                <RotateCcw className="h-4 w-4" /> Reverse run
              </Button>
            ) : null}
          </div>
        }
      />

      {run.status === 'REVERSED' ? (
        <div className="rounded-xl border border-danger/40 bg-danger-muted/30 px-4 py-3 text-sm text-danger">
          <strong>Payroll Run Reversed (Rev {run.revision ?? 1}):</strong>{' '}
          {run.reversalReason || 'Reversed for recalculation.'} You may now create a replacement run for{' '}
          {monthName(run.month)} {run.year}.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Employees" value={run.totalEmployees} />
        <StatCard label="Total gross" value={formatCurrency(run.totalGross)} />
        <StatCard label="Total deductions" value={formatCurrency(run.totalDeductions)} accent="warning" />
        <StatCard label="Total net pay" value={formatCurrency(run.totalNetPay)} accent="success" />
      </div>

      <Card>
        <CardHeader><CardTitle>Employee Payroll Items</CardTitle></CardHeader>
        <DataTable
          columns={columns}
          rows={run.items}
          emptyTitle="Not yet calculated"
          emptyDescription="Click Calculate / Preview to generate decimal payroll breakdowns for active employees."
        />
      </Card>

      <Dialog open={Boolean(selectedItem)} onOpenChange={(o) => !o && setSelectedItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Breakdown — {selectedItem?.employee.firstName} {selectedItem?.employee.lastName}
            </DialogTitle>
          </DialogHeader>
          {selectedItem ? (
            <div className="space-y-2">
              {selectedItem.breakdowns.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">{b.componentName}</p>
                    <p className="text-2xs text-muted-foreground">{b.formulaNote ?? b.componentCode}</p>
                  </div>
                  <div className="text-right">
                    <Badge variant={b.type === 'EARNING' ? 'success' : 'warning'}>{b.type}</Badge>
                    <p className="mt-0.5 font-semibold">{formatCurrency(b.amount)}</p>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-border pt-3 text-base font-semibold">
                <span>Net Salary</span>
                <span className="text-primary">{formatCurrency(selectedItem.netSalary)}</span>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={adjOpen} onOpenChange={setAdjOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add payroll adjustment</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Employee" required className="sm:col-span-2">
              <EntitySelect value={adjEmpId} onValueChange={setAdjEmpId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Type" required>
              <EntitySelect
                value={adjType}
                onValueChange={(v) => setAdjType(v as 'EARNING' | 'DEDUCTION')}
                options={[
                  { value: 'EARNING', label: 'Earning / Bonus' },
                  { value: 'DEDUCTION', label: 'Deduction / Recovery' },
                ]}
              />
            </Field>
            <Field label="Amount (INR)" required>
              <Input type="number" step="0.01" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} />
            </Field>
            <Field label="Label" required className="sm:col-span-2">
              <Input value={adjLabel} onChange={(e) => setAdjLabel(e.target.value)} placeholder="Q4 Performance Bonus" />
            </Field>
            <Field label="Reason" required className="sm:col-span-2">
              <Input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Approved by management" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjOpen(false)}>Cancel</Button>
            <Button disabled={!adjEmpId || !adjLabel || !adjAmount || !adjReason || adjMutation.isPending} onClick={() => adjMutation.mutate()}>
              {adjMutation.isPending ? 'Saving…' : 'Add adjustment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={finalizeOpen}
        onOpenChange={setFinalizeOpen}
        title="Finalize and lock payroll run?"
        description="Finalizing generates immutable employee payslips and locks this payroll period permanently."
        confirmLabel="Finalize payroll"
        onConfirm={async () => {
          await actionMutation.mutateAsync({ path: `/payroll/runs/${id}/finalize` });
        }}
      />

      <Dialog open={paidOpen} onOpenChange={setPaidOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark payroll run as paid</DialogTitle></DialogHeader>
          <Field label="Bank batch / UTR reference" required>
            <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="HDFC-NEFT-20261130-001" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaidOpen(false)}>Cancel</Button>
            <Button
              disabled={!paymentRef.trim() || actionMutation.isPending}
              onClick={() => actionMutation.mutate({ path: `/payroll/runs/${id}/mark-paid`, body: { paymentReference: paymentRef } })}
            >
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reverseOpen} onOpenChange={setReverseOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reverse finalized payroll run</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Reversing marks this run and its payslips as REVERSED, preserves immutable audit logs, unlocks linked overtime records, and allows generating a replacement run for {monthName(run.month)} {run.year}.
          </p>
          <Field label="Audit reason for reversal" required>
            <Input
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="Correction required for attendance / LWP / statutory adjustment"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverseOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={reversalReason.trim().length < 5 || actionMutation.isPending}
              onClick={() =>
                actionMutation.mutate({
                  path: `/payroll/runs/${id}/reverse`,
                  body: { reason: reversalReason.trim() },
                })
              }
            >
              Confirm reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
