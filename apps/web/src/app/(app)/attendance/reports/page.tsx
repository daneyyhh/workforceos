'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob } from '@/lib/format';
import { useDepartmentOptions } from '@/lib/options';
import type { ReportResult } from '@/lib/types';

export default function AttendanceReportsPage() {
  const toast = useToast();
  const departments = useDepartmentOptions();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [departmentId, setDepartmentId] = useState('');

  const query = useQuery({
    queryKey: ['reports', 'attendance', from, to, departmentId],
    queryFn: async () =>
      (
        await api.get<ReportResult>('/reports', {
          type: 'attendance',
          from: from || undefined,
          to: to || undefined,
          departmentId: departmentId || undefined,
        })
      ).data,
  });

  async function handleExport(format: 'csv' | 'pdf') {
    try {
      const blob = await api.blob('/reports/export', {
        type: 'attendance',
        format,
        from: from || undefined,
        to: to || undefined,
        departmentId: departmentId || undefined,
      });
      downloadBlob(blob, `attendance-report.${format}`);
    } catch (err) {
      toast.error('Export failed', getErrorMessage(err));
    }
  }

  const columns: Column<Record<string, string | number>>[] = (query.data?.columns ?? []).map((c) => ({
    key: c.key,
    header: c.label,
    align: c.align,
  }));

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Attendance Reports"
        description="Department and period-level attendance, lateness, absence, and overtime analytics."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void handleExport('csv')}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExport('pdf')}>
              <Download className="h-4 w-4" /> Export PDF
            </Button>
          </>
        }
      />

      {query.data?.summary ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {query.data.summary.map((item) => (
            <StatCard key={item.label} label={item.label} value={item.value} />
          ))}
        </div>
      ) : null}

      <Card>
        <Toolbar>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From date" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To date" />
          <EntitySelect
            value={departmentId}
            onValueChange={setDepartmentId}
            options={departments}
            placeholder="All departments"
            allowEmpty
            className="w-56"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          rowKey={(r) => Object.values(r).join(':')}
          emptyTitle="No attendance records for this period"
        />
      </Card>
    </div>
  );
}
