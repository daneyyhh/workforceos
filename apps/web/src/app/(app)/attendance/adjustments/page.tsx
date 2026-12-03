'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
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
import { formatDate, formatDateTime, todayIso } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

interface AdjustmentRow {
  id: string;
  employeeId: string;
  attendanceDate: string;
  requestedCheckInAt?: string | null;
  requestedCheckOutAt?: string | null;
  requestedStatus?: string | null;
  reason: string;
  status: string;
  reviewComments?: string | null;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
}

export default function AttendanceAdjustmentsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const canApprove = Boolean(hasPermission(me, 'attendance', 'APPROVE'));

  const [open, setOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(todayIso());
  const [checkInTime, setCheckInTime] = useState('09:30');
  const [checkOutTime, setCheckOutTime] = useState('18:30');
  const [requestedStatus, setRequestedStatus] = useState('PRESENT');
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['attendance', 'adjustments'],
    queryFn: async () => (await api.get<AdjustmentRow[]>('/attendance/adjustments')).data,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      api.post('/attendance/adjustments', {
        attendanceDate,
        requestedCheckInAt: checkInTime ? `${attendanceDate}T${checkInTime}:00+05:30` : undefined,
        requestedCheckOutAt: checkOutTime ? `${attendanceDate}T${checkOutTime}:00+05:30` : undefined,
        requestedStatus,
        reason,
      }),
    onSuccess: () => {
      toast.success('Correction request submitted');
      setOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'adjustments'] });
    },
    onError: (err) => toast.error('Submission failed', getErrorMessage(err)),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api.post(`/attendance/adjustments/${id}/${approve ? 'approve' : 'reject'}`, { comments: '' }),
    onSuccess: (_d, vars) => {
      toast.success(vars.approve ? 'Adjustment approved' : 'Adjustment rejected');
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const columns: Column<AdjustmentRow>[] = [
    { key: 'attendanceDate', header: 'Date', render: (r) => formatDate(r.attendanceDate) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    {
      key: 'requested',
      header: 'Requested times',
      render: (r) => (
        <span className="text-xs">
          {r.requestedCheckInAt ? formatDateTime(r.requestedCheckInAt) : '—'} →{' '}
          {r.requestedCheckOutAt ? formatDateTime(r.requestedCheckOutAt) : '—'}
        </span>
      ),
    },
    { key: 'reason', header: 'Reason' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        canApprove && r.status === 'PENDING' && r.employeeId !== me?.employee?.id ? (
          <div className="flex justify-end gap-1">
            <Button
              size="icon-sm"
              variant="outline"
              onClick={() => decisionMutation.mutate({ id: r.id, approve: true })}
              aria-label="Approve correction"
            >
              <Check className="h-3.5 w-3.5 text-success" />
            </Button>
            <Button
              size="icon-sm"
              variant="outline"
              onClick={() => decisionMutation.mutate({ id: r.id, approve: false })}
              aria-label="Reject correction"
            >
              <X className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Attendance Corrections"
        description="Submit missing punch corrections and process manager approvals."
        actions={
          me?.employee ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Request correction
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
          emptyTitle="No correction requests"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request attendance correction</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Attendance date" required>
              <Input type="date" value={attendanceDate} onChange={(e) => setAttendanceDate(e.target.value)} />
            </Field>
            <Field label="Requested status">
              <EntitySelect
                value={requestedStatus}
                onValueChange={setRequestedStatus}
                options={['PRESENT', 'HALF_DAY', 'LATE'].map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="Check-in time (IST)">
              <Input type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
            </Field>
            <Field label="Check-out time (IST)">
              <Input type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
            </Field>
          </FormGrid>
          <Field label="Reason" required className="mt-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Forgot to punch out / client site visit" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!reason.trim() || submitMutation.isPending} onClick={() => submitMutation.mutate()}>
              {submitMutation.isPending ? 'Submitting…' : 'Submit request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
