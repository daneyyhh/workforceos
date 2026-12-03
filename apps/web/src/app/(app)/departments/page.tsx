'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { useDebouncedValue } from '@/lib/hooks';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Department } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

interface DeptRow extends Department {
  parentDepartment?: { id: string; name: string } | null;
  headEmployee?: { id: string; firstName: string; lastName: string; employeeCode: string } | null;
}

export default function DepartmentsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'departments', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'departments', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'departments', 'DELETE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DeptRow | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [headEmployeeId, setHeadEmployeeId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<DeptRow | null>(null);
  const [reassignTo, setReassignTo] = useState('');

  const query = useQuery({
    queryKey: ['departments', page, debounced],
    queryFn: async () => {
      const res = await api.get<DeptRow[]>('/departments', { page, limit: 20, search: debounced || undefined });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setDescription('');
    setHeadEmployeeId('');
    setFormOpen(true);
  }

  function openEdit(row: DeptRow) {
    setEditing(row);
    setCode(row.code);
    setName(row.name);
    setDescription(row.description ?? '');
    setHeadEmployeeId(row.headEmployeeId ?? '');
    setFormOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.patch(`/departments/${editing.id}`, {
            name,
            description: description || undefined,
            headEmployeeId: headEmployeeId || null,
          })
        : api.post('/departments', {
            code,
            name,
            description: description || undefined,
            headEmployeeId: headEmployeeId || null,
          }),
    onSuccess: () => {
      toast.success(editing ? 'Department updated' : 'Department created');
      setFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
      void queryClient.invalidateQueries({ queryKey: ['options', 'departments'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      const qs = reassignTo ? `?reassignToDepartmentId=${encodeURIComponent(reassignTo)}` : '';
      return api.delete(`/departments/${deleteTarget!.id}${qs}`);
    },
    onSuccess: () => {
      toast.success('Department removed');
      setDeleteTarget(null);
      setReassignTo('');
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
      void queryClient.invalidateQueries({ queryKey: ['options', 'departments'] });
    },
    onError: (err) => toast.error('Cannot delete department', getErrorMessage(err)),
  });

  const columns: Column<DeptRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Department', render: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'head',
      header: 'Department head',
      render: (r) => (r.headEmployee ? `${r.headEmployee.firstName} ${r.headEmployee.lastName}` : '—'),
    },
    { key: 'employees', header: 'Employees', align: 'right', render: (r) => r._count?.employees ?? 0 },
    { key: 'teams', header: 'Teams', align: 'right', render: (r) => r._count?.teams ?? 0 },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canUpdate ? (
            <Button variant="ghost" size="icon-sm" onClick={() => openEdit(r)} aria-label="Edit department">
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-danger"
              onClick={() => {
                setDeleteTarget(r);
                setReassignTo('');
              }}
              aria-label="Delete department"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const otherDeptOptions = (query.data?.rows ?? [])
    .filter((d) => d.id !== deleteTarget?.id)
    .map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }));

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Organization"
        title="Departments"
        description="Manage corporate departments, heads, and safe employee reassignment."
        actions={
          canCreate ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New department
            </Button>
          ) : null
        }
      />

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search departments…"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No departments found"
        />
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit department' : 'Create department'}</DialogTitle>
          </DialogHeader>
          <FormGrid columns={1}>
            {!editing ? (
              <Field label="Department code" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ENG" />
              </Field>
            ) : null}
            <Field label="Department name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Engineering" />
            </Field>
            <Field label="Department head">
              <EntitySelect
                value={headEmployeeId}
                onValueChange={setHeadEmployeeId}
                options={employees}
                placeholder="Select department head"
                allowEmpty
              />
            </Field>
            <Field label="Description">
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim() || (!editing && !code.trim()) || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete department: {deleteTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm text-muted-foreground">
            <p>
              Departments with active employees require reassignment to another department before deletion.
            </p>
            {(deleteTarget?._count?.employees ?? 0) > 0 ? (
              <Field label="Reassign active employees to" required>
                <EntitySelect
                  value={reassignTo}
                  onValueChange={setReassignTo}
                  options={otherDeptOptions}
                  placeholder="Select target department"
                />
              </Field>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                deleteMutation.isPending ||
                ((deleteTarget?._count?.employees ?? 0) > 0 && !reassignTo)
              }
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Confirm delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
