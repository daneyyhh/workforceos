'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X, Ban } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useLeaveTypeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { LeaveBalance, LeaveRequest } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

const STATUS_OPTIONS = ['PENDING_MANAGER', 'PENDING_HR', 'APPROVED', 'REJECTED', 'CANCELLED'];

export default function LeavePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const leaveTypes = useLeaveTypeOptions();

  const canApprove = Boolean(hasPermission(me, 'leave', 'APPROVE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const [applyOpen, setApplyOpen] = useState(false);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState('FIRST_HALF');
  const [reason, setReason] = useState('');

  const balancesQuery = useQuery({
    queryKey: ['leave', 'balances', 'my'],
    queryFn: async () =>
      (await api.get<LeaveBalance[]>('/leave/balances', { employeeId: me?.employee?.id })).data,
    enabled: Boolean(me?.employee?.id),
  });

  const requestsQuery = useQuery({
    queryKey: ['leave', 'requests', page, debounced, status],
    queryFn: async () => {
      const res = await api.get<LeaveRequest[]>('/leave/requests', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: status || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const applyMutation = useMutation({
    mutationFn: () =>
      api.post('/leave/requests', {
        leaveTypeId,
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        isHalfDay,
        halfDaySession: isHalfDay ? halfDaySession : undefined,
        reason,
      }),
    onSuccess: () => {
      toast.success('Leave application submitted');
      setApplyOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['leave'] });
    },
    onError: (err) => toast.error('Application failed', getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' | 'cancel' }) =>
      api.post(`/leave/requests/${id}/${action}`, { comments: '' }),
    onSuccess: (_d, vars) => {
      toast.success(`Leave request ${vars.action}ed`);
      void queryClient.invalidateQueries({ queryKey: ['leave'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const columns: Column<LeaveRequest>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) =>
        r.employee ? (
          <div>
            <p className="font-medium">{r.employee.firstName} {r.employee.lastName}</p>
            <p className="text-2xs text-muted-foreground">{r.employee.employeeCode}</p>
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'leaveType', header: 'Leave type', render: (r) => r.leaveType?.name ?? '—' },
    { key: 'dates', header: 'Dates', render: (r) => `${formatDate(r.startDate)} → ${formatDate(r.endDate)}` },
    {
      key: 'totalDays',
      header: 'Days',
      align: 'right',
      render: (r) => `${Number(r.totalDays).toFixed(1)}${r.isHalfDay ? ' (Half)' : ''}`,
    },
    { key: 'reason', header: 'Reason', render: (r) => <span className="line-clamp-1 max-w-[200px]">{r.reason}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const isPending = r.status === 'PENDING_MANAGER' || r.status === 'PENDING_HR';
        const isSelf = r.employeeId === me?.employee?.id;
        return (
          <div className="flex justify-end gap-1">
            {canApprove && isPending && !isSelf ? (
              <>
                <Button size="icon-sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, action: 'approve' })} aria-label="Approve">
                  <Check className="h-3.5 w-3.5 text-success" />
                </Button>
                <Button size="icon-sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, action: 'reject' })} aria-label="Reject">
                  <X className="h-3.5 w-3.5 text-danger" />
                </Button>
              </>
            ) : null}
            {(isSelf || hasPermission(me, 'leave', 'APPROVE') === 'ALL') &&
            ['PENDING_MANAGER', 'PENDING_HR', 'APPROVED'].includes(r.status) ? (
              <Button size="icon-sm" variant="ghost" onClick={() => actionMutation.mutate({ id: r.id, action: 'cancel' })} aria-label="Cancel">
                <Ban className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Leave Management"
        title="Leave Requests & Balances"
        description="Transactional leave tracking with holiday awareness, half-day support, and manager/HR approvals."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/leave/balances">All balances</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/leave/calendar">Calendar</Link>
            </Button>
            {me?.employee ? (
              <Button size="sm" onClick={() => setApplyOpen(true)}>
                <Plus className="h-4 w-4" /> Apply leave
              </Button>
            ) : null}
          </>
        }
      />

      {me?.employee && (balancesQuery.data ?? []).length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(balancesQuery.data ?? []).map((b) => (
            <Card key={b.id}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">{b.leaveType?.name}</p>
                <p className="mt-1 text-2xl font-semibold text-foreground">{Number(b.availableDays).toFixed(1)}</p>
                <p className="text-2xs text-muted-foreground">
                  Allocated {Number(b.allocatedDays).toFixed(1)} · Used {Number(b.usedDays).toFixed(1)} · Pending {Number(b.pendingDays).toFixed(1)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search employee…"
          />
          <EntitySelect
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={STATUS_OPTIONS.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
            placeholder="All statuses"
            allowEmpty
            className="w-44"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={requestsQuery.data?.rows ?? []}
          loading={requestsQuery.isLoading}
          error={requestsQuery.isError ? getErrorMessage(requestsQuery.error) : null}
          onRetry={() => void requestsQuery.refetch()}
          meta={requestsQuery.data?.meta}
          onPageChange={setPage}
          emptyTitle="No leave requests found"
        />
      </Card>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Apply for leave</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Leave category" required className="sm:col-span-2">
              <EntitySelect value={leaveTypeId} onValueChange={setLeaveTypeId} options={leaveTypes} placeholder="Select leave type" />
            </Field>
            <Field label="Start date" required>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="End date" required>
              <Input type="date" value={isHalfDay ? startDate : endDate} disabled={isHalfDay} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          </FormGrid>
          <div className="mt-2 flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isHalfDay} onChange={(e) => setIsHalfDay(e.target.checked)} />
              Half-day leave (0.5 day)
            </label>
            {isHalfDay ? (
              <EntitySelect
                value={halfDaySession}
                onValueChange={setHalfDaySession}
                options={[
                  { value: 'FIRST_HALF', label: 'First half' },
                  { value: 'SECOND_HALF', label: 'Second half' },
                ]}
                className="w-40"
              />
            ) : null}
          </div>
          <Field label="Reason" required className="mt-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Personal or medical reason" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplyOpen(false)}>Cancel</Button>
            <Button disabled={!leaveTypeId || !reason.trim() || applyMutation.isPending} onClick={() => applyMutation.mutate()}>
              {applyMutation.isPending ? 'Submitting…' : 'Submit application'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
