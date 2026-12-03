'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { useDebouncedValue } from '@/lib/hooks';
import { hasPermission } from '@/lib/permissions';
import type { Designation } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

export default function DesignationsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const canCreate = Boolean(hasPermission(me, 'designations', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'designations', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'designations', 'DELETE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Designation | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [grade, setGrade] = useState('');
  const [level, setLevel] = useState('1');
  const [description, setDescription] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);

  const query = useQuery({
    queryKey: ['designations', page, debounced],
    queryFn: async () => {
      const res = await api.get<Designation[]>('/designations', {
        page,
        limit: 20,
        search: debounced || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.patch(`/designations/${editing.id}`, {
            title,
            grade: grade || undefined,
            level: Number(level) || 1,
            description: description || undefined,
          })
        : api.post('/designations', {
            code,
            title,
            grade: grade || undefined,
            level: Number(level) || 1,
            description: description || undefined,
          }),
    onSuccess: () => {
      toast.success(editing ? 'Designation updated' : 'Designation created');
      setFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['designations'] });
      void queryClient.invalidateQueries({ queryKey: ['options', 'designations'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/designations/${id}`),
    onSuccess: () => {
      toast.success('Designation deleted');
      void queryClient.invalidateQueries({ queryKey: ['designations'] });
    },
    onError: (err) => toast.error('Cannot delete designation', getErrorMessage(err)),
  });

  const columns: Column<Designation>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'title', header: 'Designation title', render: (r) => <span className="font-medium">{r.title}</span> },
    { key: 'grade', header: 'Grade', render: (r) => r.grade ?? '—' },
    { key: 'level', header: 'Level', align: 'right' },
    { key: 'employees', header: 'Employees', align: 'right', render: (r) => r._count?.employees ?? 0 },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canUpdate ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setEditing(r);
                setCode(r.code);
                setTitle(r.title);
                setGrade(r.grade ?? '');
                setLevel(String(r.level ?? 1));
                setDescription(r.description ?? '');
                setFormOpen(true);
              }}
              aria-label="Edit designation"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-danger"
              onClick={() => setDeleteTarget(r)}
              aria-label="Delete designation"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Organization"
        title="Designations"
        description="Manage job titles, seniority levels, and corporate pay grades."
        actions={
          canCreate ? (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setCode('');
                setTitle('');
                setGrade('');
                setLevel('1');
                setDescription('');
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> New designation
            </Button>
          ) : null
        }
      />

      <Card>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search designations…" />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No designations found"
        />
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit designation' : 'Create designation'}</DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            {!editing ? (
              <Field label="Code" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SR_SWE" />
              </Field>
            ) : null}
            <Field label="Title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Senior Software Engineer" />
            </Field>
            <Field label="Grade">
              <Input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="L3" />
            </Field>
            <Field label="Level">
              <Input type="number" min={1} value={level} onChange={(e) => setLevel(e.target.value)} />
            </Field>
          </FormGrid>
          <Field label="Description" className="mt-2">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!title.trim() || (!editing && !code.trim()) || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.title ?? 'designation'}?`}
        description="Unused designations can be removed. Designations assigned to employees are protected."
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
