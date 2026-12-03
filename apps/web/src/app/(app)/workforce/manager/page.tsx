'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Repeat, ShieldAlert, Sparkles, Timer, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { StatCard } from '@/components/ui/stat-card';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

interface ManagerPortalData {
  date: string;
  teamCount: number;
  todayAttendance: Array<{
    id: string;
    status: string;
    attendanceMode: string;
    verificationStatus: string;
    checkInAt?: string | null;
    checkOutAt?: string | null;
    employee: { employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
    shift?: { name: string } | null;
  }>;
  pendingOvertime: Array<{
    id: string;
    workDate: string;
    requestedMinutes: number;
    category: string;
    status: string;
    reason: string;
    employee: { employeeCode: string; firstName: string; lastName: string };
  }>;
  pendingSwaps: Array<{
    id: string;
    swapDate: string;
    requestType: string;
    status: string;
    reason: string;
    requesterEmployee: { employeeCode: string; firstName: string; lastName: string };
    requesterShift: { name: string };
    targetShift?: { name: string } | null;
  }>;
  pendingAvailability: Array<{
    id: string;
    availabilityType: string;
    dayOfWeek?: number | null;
    startDate?: string | null;
    endDate?: string | null;
    reason?: string | null;
    employee: { employeeCode: string; firstName: string; lastName: string };
  }>;
  openAnomalies: Array<{
    id: string;
    anomalyDate: string;
    anomalyType: string;
    severity: string;
    summary: string;
    employee: { employeeCode: string; firstName: string; lastName: string };
  }>;
}

export default function ManagerWorkforcePortalPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const isHrAll = hasPermission(me, 'overtime', 'APPROVE') === 'ALL';

  const query = useQuery({
    queryKey: ['workforce', 'manager-portal'],
    queryFn: async () => (await api.get<ManagerPortalData>('/workforce/manager-portal')).data,
  });

  const decideOtMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'manager-approve' | 'hr-approve' | 'reject' }) =>
      api.post(`/overtime/requests/${id}/${action}`, {}),
    onSuccess: () => {
      toast.success('Overtime decision saved');
      void queryClient.invalidateQueries({ queryKey: ['workforce'] });
      void queryClient.invalidateQueries({ queryKey: ['overtime'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const decideSwapMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api.post(`/shifts/swaps/${id}/${approve ? 'approve' : 'reject'}`, {}),
    onSuccess: () => {
      toast.success('Shift swap updated');
      void queryClient.invalidateQueries({ queryKey: ['workforce'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const decideAvailMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api.post(`/workforce/availability/${id}/${approve ? 'approve' : 'reject'}`, {}),
    onSuccess: () => {
      toast.success('Availability updated');
      void queryClient.invalidateQueries({ queryKey: ['workforce'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="page-shell">
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const d = query.data!;

  const rosterCols: Column<ManagerPortalData['todayAttendance'][number]>[] = [
    {
      key: 'employee',
      header: 'Team Member',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'shift', header: 'Shift', render: (r) => r.shift?.name ?? 'Default' },
    { key: 'attendanceMode', header: 'Mode', render: (r) => <StatusBadge status={r.attendanceMode} /> },
    { key: 'verificationStatus', header: 'Location', render: (r) => <StatusBadge status={r.verificationStatus} /> },
    { key: 'checkInAt', header: 'Check in', render: (r) => formatTime(r.checkInAt) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Manager Operations"
        title="Manager Workforce Portal"
        description={`Team attendance, pending approvals, shift swaps, and anomaly alerts for ${d.date}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/shifts/schedule">Shift Calendar</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/attendance/anomalies">Anomaly Queue</Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Team Size" value={d.teamCount} icon={Users} accent="primary" />
        <StatCard label="Checked In Today" value={d.todayAttendance.length} icon={Clock} accent="success" />
        <StatCard label="Pending Overtime" value={d.pendingOvertime.length} icon={Timer} accent="warning" />
        <StatCard label="Pending Swaps" value={d.pendingSwaps.length} icon={Repeat} accent="secondary" />
        <StatCard label="Open Anomalies" value={d.openAnomalies.length} icon={ShieldAlert} accent="danger" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Timer className="h-4 w-4 text-primary" /> Overtime Approvals</CardTitle>
            <Link href="/overtime" className="text-xs font-medium text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {d.pendingOvertime.length === 0 ? (
              <p className="text-xs text-muted-foreground">No pending overtime approvals for your team.</p>
            ) : (
              d.pendingOvertime.map((ot) => (
                <div key={ot.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                  <div>
                    <p className="font-medium">
                      {ot.employee.firstName} {ot.employee.lastName} · {ot.requestedMinutes}m ({ot.category})
                    </p>
                    <p className="text-muted-foreground">{formatDate(ot.workDate)} — {ot.reason}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={ot.status} />
                    <Button
                      size="icon-sm"
                      variant="outline"
                      aria-label="Approve overtime"
                      onClick={() =>
                        decideOtMutation.mutate({
                          id: ot.id,
                          action:
                            ot.status === 'PENDING_HR' && isHrAll
                              ? 'hr-approve'
                              : isHrAll && ot.status === 'PENDING_MANAGER'
                                ? 'hr-approve'
                                : 'manager-approve',
                        })
                      }
                    >
                      <Check className="h-3.5 w-3.5 text-success" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      aria-label="Reject overtime"
                      onClick={() => decideOtMutation.mutate({ id: ot.id, action: 'reject' })}
                    >
                      <X className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Repeat className="h-4 w-4 text-primary" /> Shift Swaps & Availability</CardTitle>
            <Link href="/workforce/availability" className="text-xs font-medium text-primary hover:underline">Availability</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {d.pendingSwaps.map((sw) => (
              <div key={sw.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                <div>
                  <p className="font-medium">
                    <Badge variant="outline" className="mr-1.5">{sw.requestType}</Badge>
                    {sw.requesterEmployee.firstName} {sw.requesterEmployee.lastName}
                  </p>
                  <p className="text-muted-foreground">
                    {formatDate(sw.swapDate)} · {sw.requesterShift.name} → {sw.targetShift?.name ?? 'Coverage'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={sw.status} />
                  <Button size="icon-sm" variant="outline" onClick={() => decideSwapMutation.mutate({ id: sw.id, approve: true })}>
                    <Check className="h-3.5 w-3.5 text-success" />
                  </Button>
                  <Button size="icon-sm" variant="outline" onClick={() => decideSwapMutation.mutate({ id: sw.id, approve: false })}>
                    <X className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </div>
            ))}

            {d.pendingAvailability.map((av) => (
              <div key={av.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                <div>
                  <p className="font-medium">
                    <Sparkles className="mr-1 inline h-3.5 w-3.5 text-primary" />
                    {av.employee.firstName} {av.employee.lastName} · <StatusBadge status={av.availabilityType} />
                  </p>
                  <p className="text-muted-foreground">{av.reason ?? 'Availability preference update'}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="icon-sm" variant="outline" onClick={() => decideAvailMutation.mutate({ id: av.id, approve: true })}>
                    <Check className="h-3.5 w-3.5 text-success" />
                  </Button>
                  <Button size="icon-sm" variant="outline" onClick={() => decideAvailMutation.mutate({ id: av.id, approve: false })}>
                    <X className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </div>
            ))}

            {d.pendingSwaps.length === 0 && d.pendingAvailability.length === 0 ? (
              <p className="text-xs text-muted-foreground">No pending shift swaps or availability updates.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Team Today Attendance & Verification</CardTitle></CardHeader>
        <DataTable columns={rosterCols} rows={d.todayAttendance} emptyTitle="No team check-ins recorded yet today" />
      </Card>
    </div>
  );
}
