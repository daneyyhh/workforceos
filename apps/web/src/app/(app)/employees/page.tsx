'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Upload, Users } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Avatar } from '@/components/ui/avatar';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { PageHeader } from '@/components/ui/states';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob, formatDate } from '@/lib/format';
import { useDebouncedValue, useInitialParam } from '@/lib/hooks';
import { useDepartmentOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { EmployeeSummary } from '@/lib/types';
import { fullName } from '@/lib/utils';
import type { PaginationMeta } from '@workforceos/shared';

const STATUSES = ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD', 'INACTIVE', 'RESIGNED', 'TERMINATED'];
const TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'];

export default function EmployeesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const initialSearch = useInitialParam('search');
  const [search, setSearch] = useState(initialSearch);
  const debouncedSearch = useDebouncedValue(search);
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [page, setPage] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const departments = useDepartmentOptions();
  const canCreate = Boolean(hasPermission(me, 'employees', 'CREATE'));
  const canExport = Boolean(hasPermission(me, 'employees', 'EXPORT'));

  const params = {
    page,
    limit: 20,
    search: debouncedSearch || undefined,
    departmentId: departmentId || undefined,
    employmentStatus: status || undefined,
    employmentType: employmentType || undefined,
    sortBy: 'firstName',
    sortOrder: 'asc' as const,
  };

  const query = useQuery({
    queryKey: ['employees', params],
    queryFn: async () => {
      const response = await api.get<EmployeeSummary[]>('/employees', params);
      return { rows: response.data, meta: response.meta as PaginationMeta };
    },
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return api.upload<{ created: number; skipped: number; errors: string[] }>(
        '/employees/import/csv',
        formData,
      );
    },
    onSuccess: (result) => {
      toast.success(
        'Import complete',
        `${result.created ?? 0} created, ${result.skipped ?? 0} skipped.`,
      );
      setImportOpen(false);
      setImportFile(null);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (error) => toast.error('Import failed', getErrorMessage(error)),
  });

  async function exportCsv() {
    try {
      const blob = await api.blob('/employees/export/csv', {
        search: debouncedSearch || undefined,
        departmentId: departmentId || undefined,
        employmentStatus: status || undefined,
      });
      downloadBlob(blob, `workforceos-employees-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('Export ready', 'The employee CSV has been downloaded.');
    } catch (error) {
      toast.error('Export failed', getErrorMessage(error));
    }
  }

  const columns: Column<EmployeeSummary>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar firstName={row.firstName} lastName={row.lastName} size="sm" />
          <div className="min-w-0">
            <Link href={`/employees/${row.id}`} className="block truncate text-sm font-medium hover:text-primary">
              {fullName(row)}
            </Link>
            <p className="truncate text-2xs text-muted-foreground">
              {row.employeeCode}
              {row.department?.name ? <span className="md:hidden"> · {row.department.name}</span> : null}
            </p>
          </div>
        </div>
      ),
    },
    { key: 'department', header: 'Department', hideOnMobile: true, render: (row) => row.department?.name ?? '—' },
    { key: 'designation', header: 'Designation', hideOnMobile: true, render: (row) => row.designation?.title ?? '—' },
    {
      key: 'employmentType',
      header: 'Type',
      hideOnMobile: true,
      render: (row) => (row.employmentType ? row.employmentType.replaceAll('_', ' ') : '—'),
    },
    { key: 'joiningDate', header: 'Joined', hideOnMobile: true, render: (row) => formatDate(row.joiningDate) },
    { key: 'employmentStatus', header: 'Status', render: (row) => <StatusBadge status={row.employmentStatus} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => (
        <Button asChild variant="ghost" size="sm">
          <Link href={`/employees/${row.id}`}>View</Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="People directory"
        title="Employees"
        description="Search, filter and manage the full employee lifecycle with role-based field visibility."
        actions={
          <>
            {canExport ? (
              <Button variant="outline" size="sm" onClick={() => void exportCsv()}>
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
            ) : null}
            {canCreate ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="h-3.5 w-3.5" /> Import
                </Button>
                <Button asChild size="sm">
                  <Link href="/employees/new">
                    <Plus className="h-3.5 w-3.5" /> New employee
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Card>
        <Toolbar
          actions={
            <span className="text-xs text-muted-foreground">
              {query.data?.meta ? `${query.data.meta.total} employees` : ''}
            </span>
          }
        >
          <SearchInput value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Search name, code, email…" />
          <div className="w-full sm:w-48">
            <EntitySelect
              value={departmentId}
              onValueChange={(value) => { setDepartmentId(value); setPage(1); }}
              options={departments}
              placeholder="All departments"
              allowNone
              noneLabel="All departments"
            />
          </div>
          <div className="w-full sm:w-40">
            <EntitySelect
              value={status}
              onValueChange={(value) => { setStatus(value); setPage(1); }}
              options={STATUSES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
              placeholder="All statuses"
              allowNone
              noneLabel="All statuses"
            />
          </div>
          <div className="w-full sm:w-40">
            <EntitySelect
              value={employmentType}
              onValueChange={(value) => { setEmploymentType(value); setPage(1); }}
              options={TYPES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
              placeholder="All types"
              allowNone
              noneLabel="All types"
            />
          </div>
        </Toolbar>

        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No employees found"
          emptyDescription="Adjust your filters or register a new employee."
          emptyAction={
            canCreate ? (
              <Button asChild size="sm">
                <Link href="/employees/new">
                  <Users className="h-4 w-4" /> Add employee
                </Link>
              </Button>
            ) : undefined
          }
        />
      </Card>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import employees from CSV</DialogTitle>
            <DialogDescription>
              Required columns: employeeCode, firstName, lastName, workEmail, phone, joiningDate,
              departmentCode, designationCode, workLocation. Rows with duplicate codes or emails are skipped.
            </DialogDescription>
          </DialogHeader>
          <Field label="CSV file" htmlFor="csv" required>
            <Input
              id="csv"
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          {importFile ? (
            <p className="text-xs text-muted-foreground">
              Selected: {importFile.name} · {(importFile.size / 1024).toFixed(1)} KB
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button
              onClick={() => importFile && importMutation.mutate(importFile)}
              disabled={!importFile || importMutation.isPending}
            >
              {importMutation.isPending ? 'Importing…' : 'Start import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
