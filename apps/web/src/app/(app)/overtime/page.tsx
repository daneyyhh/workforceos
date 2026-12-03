'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { OVERTIME_CATEGORIES } from '@workforceos/shared';
import { Check, Coins, Lock, Plus, Timer, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input, Textarea } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { OvertimeRequest } from '@/lib/types';

interface OvertimeRecordRow {
  id: string;
  workDate: string;
  approvedMinutes: number;
  approvedHours: string;
  category: string;
  multiplier: string;
  effectivePayHours: string;
  isPaid: boolean;
  employee: { employeeCode: string; firstName: string; lastName: string };
  paidPayrollRun?: { month: number; year: number; status: string } | null;
}

interface OvertimeSummary {
  totalRecords: number;
  totalApprovedHours: string;
  unpaidEffectiveHours: string;
  paidEffectiveHours: string;
  pendingManagerCount: number;
  pendingHrCount: number;
}

export default function OvertimePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const approveScope = hasPermission(me, 'overtime', 'APPROVE');
  const canManagerApprove = Boolean(approveScope);
  const canHrApprove = approveScope === 'ALL';

  const [open, setOpen] = useState(false);
  const [workDate, setWorkDate] = useState(todayIso());
  const [startTime, setStartTime] = useState('18:30');
  const [endTime, setEndTime] = useState('20:30');
  const [category, setCategory] = useState('WEEKDAY');
  const [reason, setReason] = useState('');

  const requestsQuery = useQuery({
    queryKey: ['overtime', 'requests'],
    queryFn: async () => (await api.get<OvertimeRequest[]>('/overtime/requests')).data,
  });

  const recordsQuery = useQuery({
    queryKey: ['overtime', 'records'],
    queryFn: async () => (await api.get<OvertimeRecordRow[]>('/overtime/records')).data,
  });

  const summaryQuery = useQuery({
    queryKey: ['overtime', 'summary'],
    queryFn: async () => (await api.get<OvertimeSummary>('/overtime/reports/summary')).data,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      api.post('/overtime/requests', {
        workDate,
        startTime,
        endTime,
        category,
        reason,
      }),
    onSuccess: () => {
      toast.success('Overtime request submitted');
      setOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['overtime'] });
    },
    onError: (err) => toast.error('Overtime submission rejected', getErrorMessage(err)),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: 'manager-approve' | 'hr-approve' | 'reject' }) =>
      api.post(`/overtime/requests/${id}/${stage}`, {}),
    onSuccess: () => {
      toast.success('Overtime workflow updated');
      void queryClient.invalidateQueries({ queryKey: ['overtime'] });
    },
    onError: (err) => toast.error('Decision failed', getErrorMessage(err)),
  });

  const reqCols: Column<OvertimeRequest>[] = [
    { key: 'workDate', header: 'Work Date', render: (r) => formatDate(r.workDate) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) =>
        r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : '—',
    },
    { key: 'category', header: 'Category', render: (r) => <StatusBadge status={r.category} /> },
    { key: 'requestedMinutes', header: 'Duration (min)', align: 'right' },
    { key: 'multiplier', header: 'Rate', align: 'right', render: (r) => `${r.multiplier}x` },
    { key: 'status', header: 'Stage', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'reason', header: 'Justification', render: (r) => <span className="text-xs">{r.reason}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canManagerApprove && r.status === 'PENDING_MANAGER' && !canHrApprove ? (
            <Button size="sm" variant="outline" onClick={() => decisionMutation.mutate({ id: r.id, stage: 'manager-approve' })}>
              <Check className="h-3.5 w-3.5 text-success" /> Manager Approve
            </Button>
          ) : null}
          {canHrApprove && (r.status === 'PENDING_MANAGER' || r.status === 'PENDING_HR') ? (
            <>
              {r.status === 'PENDING_MANAGER' ? (
                <Button size="sm" variant="outline" onClick={() => decisionMutation.mutate({ id: r.id, stage: 'manager-approve' })}>
                  Mgr Stage
                </Button>
              ) : null}
              <Button size="sm" onClick={() => decisionMutation.mutate({ id: r.id, stage: 'hr-approve' })}>
                <Check className="h-3.5 w-3.5" /> HR Final Approve
              </Button>
            </>
          ) : null}
          {canManagerApprove && (r.status === 'PENDING_MANAGER' || r.status === 'PENDING_HR') ? (
            <Button size="icon-sm" variant="outline" aria-label="Reject overtime" onClick={() => decisionMutation.mutate({ id: r.id, stage: 'reject' })}>
              <X className="h-3.5 w-3.5 text-danger" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const recCols: Column<OvertimeRecordRow>[] = [
    { key: 'workDate', header: 'Work Date', render: (r) => formatDate(r.workDate) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'category', header: 'Category', render: (r) => <StatusBadge status={r.category} /> },
    { key: 'approvedHours', header: 'Approved Hrs', align: 'right' },
    { key: 'multiplier', header: 'Multiplier', align: 'right', render: (r) => `${r.multiplier}x` },
    { key: 'effectivePayHours', header: 'Weighted Pay Hrs', align: 'right' },
    {
      key: 'isPaid',
      header: 'Payroll Lock',
      render: (r) =>
        r.isPaid ? (
          <Badge variant="success">
            <Lock className="h-3 w-3" /> Paid ({r.paidPayrollRun?.month}/{r.paidPayrollRun?.year})
          </Badge>
        ) : (
          <Badge variant="warning">Unpaid · Ready for Payroll</Badge>
        ),
    },
  ];

  const sum = summaryQuery.data;

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Working Hours & Payroll Integration"
        title="Overtime Management"
        description="Dual Manager & HR overtime approvals with policy caps, multipliers, and payroll payout locking."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Request overtime
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Approved OT Hours" value={sum?.totalApprovedHours ?? '0.00'} icon={Timer} accent="primary" />
        <StatCard label="Queued for Next Payroll" value={sum?.unpaidEffectiveHours ?? '0.00'} hint="Weighted hrs" icon={Coins} accent="warning" />
        <StatCard label="Pending Manager" value={sum?.pendingManagerCount ?? 0} accent="secondary" />
        <StatCard label="Pending HR" value={sum?.pendingHrCount ?? 0} accent="success" />
      </div>

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">Overtime Requests</TabsTrigger>
          <TabsTrigger value="records">Approved Payroll Ledger</TabsTrigger>
        </TabsList>

        <TabsContent value="requests">
          <Card>
            <DataTable
              columns={reqCols}
              rows={requestsQuery.data ?? []}
              loading={requestsQuery.isLoading}
              emptyTitle="No overtime requests found"
            />
          </Card>
        </TabsContent>

        <TabsContent value="records">
          <Card>
            <DataTable
              columns={recCols}
              rows={recordsQuery.data ?? []}
              loading={recordsQuery.isLoading}
              emptyTitle="No approved overtime records yet"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit Overtime Request</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Work Date" required>
              <Input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} />
            </Field>
            <Field label="Overtime Category" required>
              <EntitySelect
                value={category}
                onValueChange={setCategory}
                options={OVERTIME_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </Field>
            <Field label="Start Time (IST)" required>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
            <Field label="End Time (IST)" required>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
            <Field label="Work Justification" required className="sm:col-span-2">
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Release hotfix, emergency client deployment, or weekend cutover" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!reason.trim() || submitMutation.isPending} onClick={() => submitMutation.mutate()}>
              Submit request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
