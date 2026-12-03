'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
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
import { hasPermission } from '@/lib/permissions';
import type { ReportResult } from '@/lib/types';

const REPORT_TYPES = [
  { value: 'headcount', label: 'Headcount & Distribution' },
  { value: 'attendance', label: 'Attendance & Absence' },
  { value: 'leave', label: 'Leave Utilization' },
  { value: 'payroll', label: 'Payroll & Expenditure' },
  { value: 'recruitment', label: 'Recruitment Pipeline' },
  { value: 'turnover', label: 'Employee Turnover' },
  { value: 'assets', label: 'Asset Allocation' },
  { value: 'performance', label: 'Performance Outcomes' },
  { value: 'clients', label: 'Clients & Engagements' },
];

export default function ReportsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const departments = useDepartmentOptions();
  const canExport = Boolean(hasPermission(me, 'reports', 'EXPORT'));

  const [type, setType] = useState('headcount');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [departmentId, setDepartmentId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [sortBy, setSortBy] = useState('');

  const query = useQuery({
    queryKey: ['reports', type, year, departmentId, from, to, search, sortBy, sortOrder],
    queryFn: async () =>
      (
        await api.get<ReportResult>('/reports', {
          type,
          year,
          departmentId: departmentId || undefined,
          from: from || undefined,
          to: to || undefined,
          search: search || undefined,
          sortBy: sortBy || undefined,
          sortOrder: sortBy ? sortOrder : undefined,
        })
      ).data,
  });

  async function handleExport(format: 'csv' | 'xlsx' | 'pdf') {
    try {
      const blob = await api.blob('/reports/export', {
        type,
        format,
        year,
        departmentId: departmentId || undefined,
        from: from || undefined,
        to: to || undefined,
        search: search || undefined,
        sortBy: sortBy || undefined,
        sortOrder: sortBy ? sortOrder : undefined,
      });
      downloadBlob(blob, `workforceos-${type}.${format}`);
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
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Analytics & Reporting"
        title={query.data?.title ?? 'Enterprise Reports'}
        description="Real-time database analytics across workforce, attendance, payroll, recruitment, assets, and performance."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </Button>
            {canExport ? (
              <>
                <Button variant="outline" size="sm" onClick={() => void handleExport('csv')}>
                  <Download className="h-4 w-4" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => void handleExport('xlsx')}>
                  <Download className="h-4 w-4" /> Excel (.xlsx)
                </Button>
                <Button size="sm" onClick={() => void handleExport('pdf')}>
                  <Download className="h-4 w-4" /> PDF
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {query.data?.summary ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {query.data.summary.map((s) => (
            <StatCard key={s.label} label={s.label} value={s.value} />
          ))}
        </div>
      ) : null}

      <Card>
        <Toolbar className="print:hidden">
          <EntitySelect
            value={type}
            onValueChange={(v) => {
              setType(v);
              setSortBy('');
            }}
            options={REPORT_TYPES}
            className="w-56"
          />
          <EntitySelect
            value={year}
            onValueChange={setYear}
            options={['2025', '2026', '2027'].map((y) => ({ value: y, label: `Year ${y}` }))}
            className="w-32"
          />
          <EntitySelect
            value={departmentId}
            onValueChange={setDepartmentId}
            options={departments}
            placeholder="All departments"
            allowEmpty
            className="w-48"
          />
          <Input
            placeholder="Search rows…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-44"
          />
          {query.data?.columns?.length ? (
            <>
              <EntitySelect
                value={sortBy}
                onValueChange={setSortBy}
                allowEmpty
                placeholder="Sort column"
                options={query.data.columns.map((c) => ({ value: c.key, label: c.label }))}
                className="w-40"
              />
              <EntitySelect
                value={sortOrder}
                onValueChange={(v) => setSortOrder(v as 'asc' | 'desc')}
                options={[
                  { value: 'asc', label: 'Asc' },
                  { value: 'desc', label: 'Desc' },
                ]}
                className="w-24"
              />
            </>
          ) : null}
          {type === 'attendance' ? (
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-36" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-36" />
            </>
          ) : null}
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          rowKey={(r) => Object.values(r).join(':')}
          emptyTitle="No records for selected report filters"
        />
      </Card>
    </div>
  );
}
