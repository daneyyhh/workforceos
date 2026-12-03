'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Coffee, LogIn, LogOut, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatTime, formatTimeFromMinutes, todayIso } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { PaginationMeta } from '@workforceos/shared';

interface AttendanceRow {
  id: string;
  employeeId: string;
  attendanceDate: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: string;
  source: string;
  attendanceMode?: string;
  verificationStatus?: string;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
  shift?: { name: string; startTime: string; endTime: string } | null;
}

interface TodayStatus {
  record: {
    id: string;
    checkInAt?: string | null;
    checkOutAt?: string | null;
    workedMinutes: number;
    breakMinutes: number;
    status: string;
    breaks?: Array<{ id: string; breakStartAt: string; breakEndAt?: string | null }>;
  } | null;
  shift: { name: string; startTime: string; endTime: string } | null;
  timezone: string;
}

const ATT_STATUSES = ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];

export default function AttendancePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canHrAdjust = Boolean(hasPermission(me, 'attendance', 'UPDATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [hrOpen, setHrOpen] = useState(false);
  const [hrEmpId, setHrEmpId] = useState('');
  const [hrDate, setHrDate] = useState(todayIso());
  const [hrIn, setHrIn] = useState('09:30');
  const [hrOut, setHrOut] = useState('18:30');
  const [hrStatus, setHrStatus] = useState('PRESENT');
  const [hrNotes, setHrNotes] = useState('');

  const myStatusQuery = useQuery({
    queryKey: ['attendance', 'my-status'],
    queryFn: async () => (await api.get<TodayStatus>('/attendance/my-status')).data,
  });

  const listQuery = useQuery({
    queryKey: ['attendance', 'list', page, debounced, statusFilter, fromDate, toDate],
    queryFn: async () => {
      const res = await api.get<AttendanceRow[]>('/attendance', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: statusFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const actionMutation = useMutation({
    mutationFn: (endpoint: string) => api.post(endpoint, { source: 'WEB' }),
    onSuccess: (_data, endpoint) => {
      const msg = endpoint.includes('check-in')
        ? 'Checked in'
        : endpoint.includes('check-out')
          ? 'Checked out'
          : endpoint.includes('break/start')
            ? 'Break started'
            : 'Break ended';
      toast.success(msg);
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const hrAdjustMutation = useMutation({
    mutationFn: () =>
      api.post('/attendance/hr-adjust', {
        employeeId: hrEmpId,
        attendanceDate: hrDate,
        checkInAt: hrIn ? `${hrDate}T${hrIn}:00+05:30` : undefined,
        checkOutAt: hrOut ? `${hrDate}T${hrOut}:00+05:30` : undefined,
        status: hrStatus,
        notes: hrNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Attendance updated by HR');
      setHrOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => toast.error('Adjustment failed', getErrorMessage(err)),
  });

  const rec = myStatusQuery.data?.record;
  const isCheckedIn = Boolean(rec?.checkInAt && !rec?.checkOutAt);
  const onBreak = Boolean(rec?.breaks?.some((b) => !b.breakEndAt));

  const columns: Column<AttendanceRow>[] = [
    { key: 'attendanceDate', header: 'Date', render: (r) => formatDate(r.attendanceDate) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <Link href={`/employees/${r.employee.id}`} className="font-medium hover:text-primary">
            {r.employee.firstName} {r.employee.lastName}
          </Link>
          <p className="text-2xs text-muted-foreground">
            {r.employee.employeeCode} · {r.employee.department?.name ?? '—'}
          </p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'checkInAt', header: 'Check in', render: (r) => formatTime(r.checkInAt) },
    { key: 'checkOutAt', header: 'Check out', render: (r) => formatTime(r.checkOutAt) },
    { key: 'workedMinutes', header: 'Worked', align: 'right', render: (r) => formatTimeFromMinutes(r.workedMinutes) },
    { key: 'overtimeMinutes', header: 'Overtime', align: 'right', hideOnMobile: true, render: (r) => formatTimeFromMinutes(r.overtimeMinutes) },
    {
      key: 'attendanceMode',
      header: 'Mode',
      hideOnMobile: true,
      render: (r) => <span className="text-xs font-medium text-foreground">{(r.attendanceMode ?? 'OFFICE').replaceAll('_', ' ')}</span>,
    },
    { key: 'verificationStatus', header: 'Verification', render: (r) => <StatusBadge status={r.verificationStatus ?? 'NOT_APPLICABLE'} /> },
    { key: 'source', header: 'Source', hideOnMobile: true },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Attendance"
        description="Server-timestamped check-ins, geolocation verification, biometric punches, and attendance logs."
        subnav={[
          { label: 'Attendance Logs', href: '/attendance', active: true },
          { label: 'Workforce Control', href: '/workforce/dashboard' },
          { label: 'Locations', href: '/attendance/locations' },
          { label: 'Biometrics', href: '/attendance/biometrics' },
          { label: 'Anomalies', href: '/attendance/anomalies' },
          { label: 'Monthly timesheet', href: '/attendance/timesheet' },
          { label: 'Corrections', href: '/attendance/adjustments' },
        ]}
        actions={
          canHrAdjust ? (
            <Button size="sm" onClick={() => setHrOpen(true)}>
              <SlidersHorizontal className="h-4 w-4" /> HR adjust
            </Button>
          ) : null
        }
      />

      {me?.employee ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" /> Today&apos;s Attendance Session
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Assigned shift: {myStatusQuery.data?.shift ? `${myStatusQuery.data.shift.name} (${myStatusQuery.data.shift.startTime}–${myStatusQuery.data.shift.endTime})` : 'Default'} · Timezone: Asia/Kolkata
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!rec?.checkInAt ? (
                <Button size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate('/attendance/check-in')}>
                  <LogIn className="h-4 w-4" /> Check in
                </Button>
              ) : null}
              {isCheckedIn && !onBreak ? (
                <Button variant="outline" size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate('/attendance/break/start')}>
                  <Coffee className="h-4 w-4" /> Start break
                </Button>
              ) : null}
              {isCheckedIn && onBreak ? (
                <Button variant="outline" size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate('/attendance/break/end')}>
                  <Coffee className="h-4 w-4" /> End break
                </Button>
              ) : null}
              {isCheckedIn ? (
                <Button variant="destructive" size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate('/attendance/check-out')}>
                  <LogOut className="h-4 w-4" /> Check out
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 border-t border-border pt-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <div className="mt-1">{rec ? <StatusBadge status={rec.status} /> : <span className="text-sm text-muted-foreground">Not checked in</span>}</div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check in</p>
              <p className="mt-1 text-sm font-medium">{formatTime(rec?.checkInAt)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Check out</p>
              <p className="mt-1 text-sm font-medium">{formatTime(rec?.checkOutAt)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Worked / Break</p>
              <p className="mt-1 text-sm font-medium">
                {formatTimeFromMinutes(rec?.workedMinutes)} / {formatTimeFromMinutes(rec?.breakMinutes)}
              </p>
            </div>
          </CardContent>
        </Card>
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
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={ATT_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
            placeholder="All statuses"
            allowEmpty
            className="w-40"
          />
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36" aria-label="From date" />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36" aria-label="To date" />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={listQuery.data?.rows ?? []}
          loading={listQuery.isLoading}
          error={listQuery.isError ? getErrorMessage(listQuery.error) : null}
          onRetry={() => void listQuery.refetch()}
          meta={listQuery.data?.meta}
          onPageChange={setPage}
          emptyTitle="No attendance records match your filters"
        />
      </Card>

      <Dialog open={hrOpen} onOpenChange={setHrOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>HR Direct Attendance Adjustment</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Employee" required className="sm:col-span-2">
              <EntitySelect value={hrEmpId} onValueChange={setHrEmpId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Date" required>
              <Input type="date" value={hrDate} onChange={(e) => setHrDate(e.target.value)} />
            </Field>
            <Field label="Status" required>
              <EntitySelect
                value={hrStatus}
                onValueChange={setHrStatus}
                options={ATT_STATUSES.map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="Check-in time (IST)">
              <Input type="time" value={hrIn} onChange={(e) => setHrIn(e.target.value)} />
            </Field>
            <Field label="Check-out time (IST)">
              <Input type="time" value={hrOut} onChange={(e) => setHrOut(e.target.value)} />
            </Field>
          </FormGrid>
          <Field label="Notes" className="mt-2">
            <Input value={hrNotes} onChange={(e) => setHrNotes(e.target.value)} placeholder="Reason for manual adjustment" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHrOpen(false)}>Cancel</Button>
            <Button disabled={!hrEmpId || !hrDate || hrAdjustMutation.isPending} onClick={() => hrAdjustMutation.mutate()}>
              {hrAdjustMutation.isPending ? 'Saving…' : 'Save adjustment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
