'use client';

import { useQuery } from '@tanstack/react-query';
import { ATTENDANCE_MODES } from '@workforceos/shared';
import {
  Activity,
  Clock,
  Fingerprint,
  MapPinOff,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import { useDepartmentOptions, useShiftOptions } from '@/lib/options';
import type { OfficeLocation } from '@/lib/types';

interface WorkforceDashboardPayload {
  asOfDate: string;
  summary: {
    totalActiveEmployees: number;
    presentToday: number;
    lateToday: number;
    remoteHybridToday: number;
    onLeaveToday: number;
    outsideGeofenceToday: number;
    openAnomaliesCount: number;
    pendingOvertimeRequests: number;
    pendingShiftSwaps: number;
    approvedOvertimeHours: string;
    unpaidOvertimeEffectiveHours: string;
  };
  modeCounts: Record<string, number>;
  verificationCounts: Record<string, number>;
  anomalyByType: Record<string, number>;
  biometrics: {
    totalDevices: number;
    activeDevices: number;
    failedDevices: number;
    devices: Array<{
      id: string;
      code: string;
      name: string;
      provider: string;
      isActive: boolean;
      lastSyncStatus?: string | null;
      lastSyncMessage?: string | null;
    }>;
  };
  dailyTrend: Array<{ date: string; present: number; late: number; remote: number; office: number }>;
  todayRoster: Array<{
    id: string;
    status: string;
    attendanceMode: string;
    verificationStatus: string;
    checkInAt?: string | null;
    employee: { employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
    officeLocation?: { name: string } | null;
  }>;
}

export default function WorkforceDashboardPage() {
  const departments = useDepartmentOptions();
  const shifts = useShiftOptions();

  const [departmentId, setDepartmentId] = useState('');
  const [officeLocationId, setOfficeLocationId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [attendanceMode, setAttendanceMode] = useState('');

  const locationsQuery = useQuery({
    queryKey: ['attendance', 'locations'],
    queryFn: async () => (await api.get<OfficeLocation[]>('/attendance/locations')).data,
  });

  const dashboardQuery = useQuery({
    queryKey: ['workforce', 'dashboard', departmentId, officeLocationId, shiftId, attendanceMode],
    queryFn: async () =>
      (
        await api.get<WorkforceDashboardPayload>('/workforce/dashboard', {
          departmentId: departmentId || undefined,
          officeLocationId: officeLocationId || undefined,
          shiftId: shiftId || undefined,
          attendanceMode: attendanceMode || undefined,
        })
      ).data,
  });

  if (dashboardQuery.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (dashboardQuery.isError) {
    return (
      <div className="page-shell">
        <ErrorState message={getErrorMessage(dashboardQuery.error)} onRetry={() => void dashboardQuery.refetch()} />
      </div>
    );
  }

  const d = dashboardQuery.data!;
  const modeChartData = Object.entries(d.modeCounts).map(([mode, count]) => ({
    mode: mode.replaceAll('_', ' '),
    count,
  }));

  const rosterCols: Column<WorkforceDashboardPayload['todayRoster'][number]>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'dept', header: 'Department', render: (r) => r.employee.department?.name ?? '—' },
    { key: 'mode', header: 'Mode', render: (r) => <StatusBadge status={r.attendanceMode} /> },
    { key: 'location', header: 'Location', render: (r) => r.officeLocation?.name ?? '—' },
    { key: 'ver', header: 'Verification', render: (r) => <StatusBadge status={r.verificationStatus} /> },
    { key: 'in', header: 'Check in', render: (r) => formatTime(r.checkInAt) },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="WorkforceOS V2.0"
        title="Workforce Operations Dashboard"
        description={`Live workforce attendance modes, geofence verification, overtime accumulation, and device sync telemetry (${formatDate(d.asOfDate)}).`}
        subnav={[
          { label: 'Workforce Control', href: '/workforce/dashboard', active: true },
          { label: 'Attendance Logs', href: '/attendance' },
          { label: 'Anomalies', href: '/attendance/anomalies' },
          { label: 'Overtime Approvals', href: '/overtime' },
          { label: 'Schedule Planner', href: '/shifts/schedule' },
        ]}
        actions={
          <Button asChild size="sm">
            <Link href="/shifts/schedule">Schedule Planner</Link>
          </Button>
        }
      />

      <Card>
        <Toolbar>
          <EntitySelect
            value={departmentId}
            onValueChange={setDepartmentId}
            options={departments}
            placeholder="All departments"
            noneLabel="All departments"
            allowEmpty
            className="w-48"
          />
          <EntitySelect
            value={officeLocationId}
            onValueChange={setOfficeLocationId}
            options={(locationsQuery.data ?? []).map((o) => ({ value: o.id, label: o.name }))}
            placeholder="All offices"
            noneLabel="All offices"
            allowEmpty
            className="w-48"
          />
          <EntitySelect
            value={shiftId}
            onValueChange={setShiftId}
            options={shifts}
            placeholder="All shifts"
            noneLabel="All shifts"
            allowEmpty
            className="w-44"
          />
          <EntitySelect
            value={attendanceMode}
            onValueChange={setAttendanceMode}
            options={ATTENDANCE_MODES.map((m) => ({ value: m, label: m.replaceAll('_', ' ') }))}
            placeholder="All work modes"
            noneLabel="All work modes"
            allowEmpty
            className="w-44"
          />
        </Toolbar>
      </Card>

      <div className="kpi-band grid-cols-2 lg:grid-cols-4">
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Present Today</p>
          <p className="type-metric mt-2 text-success">{d.summary.presentToday} / {d.summary.totalActiveEmployees}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{d.summary.lateToday} late arrivals</p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Remote &amp; Hybrid</p>
          <p className="type-metric mt-2 text-primary">{d.summary.remoteHybridToday}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{d.summary.onLeaveToday} on leave today</p>
        </div>
        <Link href="/attendance/anomalies" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Open Anomalies</p>
          <p className="type-metric mt-2 text-danger">{d.summary.openAnomaliesCount}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{d.summary.outsideGeofenceToday} outside geofence today</p>
        </Link>
        <Link href="/overtime" className="block p-4 transition-colors hover:bg-muted/35 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Approved Overtime</p>
          <p className="type-metric mt-2 text-warning">{d.summary.approvedOvertimeHours}h</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{d.summary.pendingOvertimeRequests} pending approval</p>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-primary" /> 7-Day Attendance &amp; Mode Trend</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="office" name="In-Office" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="remote" name="Remote/Field" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><MapPinOff className="h-4 w-4 text-primary" /> Mode Mix &amp; Verification Health</CardTitle></CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Attendance Modes (7d)</p>
              <div className="divide-y divide-border/70">
                {modeChartData.map((m) => (
                  <div key={m.mode} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-medium text-foreground">{m.mode}</span>
                    <span className="font-semibold tabular-nums text-muted-foreground">{m.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Biometric Sync Health</p>
              <div className="mb-2 flex items-center justify-between border-b border-border pb-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Fingerprint className="h-4 w-4 text-primary" />
                  {d.biometrics.activeDevices} / {d.biometrics.totalDevices} Devices Active
                </span>
                <span className="text-muted-foreground">{d.biometrics.failedDevices} failed</span>
              </div>
              <div className="divide-y divide-border/70">
                {d.biometrics.devices.slice(0, 3).map((dev) => (
                  <div key={dev.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="truncate font-medium text-foreground">{dev.name}</span>
                    <StatusBadge status={dev.lastSyncStatus ?? 'DRAFT'} />
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> Today&apos;s Live Check-In Roster</CardTitle></CardHeader>
        <DataTable columns={rosterCols} rows={d.todayRoster} emptyTitle="No check-ins recorded yet today" />
      </Card>
    </div>
  );
}
