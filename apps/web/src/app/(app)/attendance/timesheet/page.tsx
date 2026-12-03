'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatTime, formatTimeFromMinutes, monthName } from '@/lib/format';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import { CalendarCheck2, Clock, Timer } from 'lucide-react';

interface TimesheetDay {
  date: string;
  derivedStatus: string | null;
  holidayName: string | null;
  leaveType: string | null;
  record: {
    checkInAt?: string | null;
    checkOutAt?: string | null;
    workedMinutes: number;
    overtimeMinutes: number;
    lateMinutes: number;
  } | null;
}

interface TimesheetResponse {
  employeeId: string;
  month: number;
  year: number;
  summary: {
    presentDays: number;
    lateDays: number;
    halfDays: number;
    totalWorkedMinutes: number;
    totalOvertimeMinutes: number;
  };
  days: TimesheetDay[];
}

export default function TimesheetPage() {
  const { me } = useAuth();
  const canPickAny = hasPermission(me, 'attendance', 'READ') !== 'SELF';
  const employees = useEmployeeOptions();

  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [employeeId, setEmployeeId] = useState('');

  const query = useQuery({
    queryKey: ['attendance', 'timesheet', month, year, employeeId],
    queryFn: async () =>
      (
        await api.get<TimesheetResponse>('/attendance/timesheet', {
          month,
          year,
          employeeId: employeeId || me?.employee?.id || undefined,
        })
      ).data,
    enabled: Boolean(employeeId || me?.employee?.id),
  });

  const columns: Column<TimesheetDay>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (r.derivedStatus ? <StatusBadge status={r.derivedStatus} /> : <span className="text-xs text-muted-foreground">Upcoming</span>),
    },
    { key: 'checkIn', header: 'Check in', render: (r) => formatTime(r.record?.checkInAt) },
    { key: 'checkOut', header: 'Check out', render: (r) => formatTime(r.record?.checkOutAt) },
    { key: 'worked', header: 'Worked', align: 'right', render: (r) => formatTimeFromMinutes(r.record?.workedMinutes) },
    { key: 'overtime', header: 'Overtime', align: 'right', render: (r) => formatTimeFromMinutes(r.record?.overtimeMinutes) },
    {
      key: 'notes',
      header: 'Holiday / Leave',
      render: (r) =>
        r.holidayName ? (
          <Badge variant="outline">{r.holidayName}</Badge>
        ) : r.leaveType ? (
          <Badge variant="secondary">{r.leaveType}</Badge>
        ) : (
          '—'
        ),
    },
  ];

  const sum = query.data?.summary;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Monthly Timesheet"
        description="Consolidated daily attendance, holidays, approved leaves, and overtime totals."
      />

      {sum ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Present days" value={sum.presentDays} hint={`${sum.lateDays} late · ${sum.halfDays} half-day`} icon={CalendarCheck2} accent="success" />
          <StatCard label="Total worked hours" value={formatTimeFromMinutes(sum.totalWorkedMinutes)} icon={Clock} />
          <StatCard label="Total overtime" value={formatTimeFromMinutes(sum.totalOvertimeMinutes)} icon={Timer} accent="primary" />
        </div>
      ) : null}

      <Card>
        <Toolbar>
          <EntitySelect
            value={month}
            onValueChange={setMonth}
            options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1) }))}
            className="w-40"
          />
          <EntitySelect
            value={year}
            onValueChange={setYear}
            options={['2025', '2026', '2027'].map((y) => ({ value: y, label: y }))}
            className="w-28"
          />
          {canPickAny ? (
            <EntitySelect
              value={employeeId}
              onValueChange={setEmployeeId}
              options={employees}
              placeholder="Current employee"
              allowEmpty
              className="w-64"
            />
          ) : null}
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.days ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          rowKey={(r) => r.date}
          emptyTitle="No timesheet rows available"
        />
      </Card>
    </div>
  );
}
