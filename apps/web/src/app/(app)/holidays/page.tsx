'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { Holiday } from '@/lib/types';

const TYPES = ['NATIONAL', 'REGIONAL', 'COMPANY', 'OPTIONAL'];

export default function HolidaysPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'holidays', 'CREATE'));
  const canDelete = Boolean(hasPermission(me, 'holidays', 'DELETE'));

  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [type, setType] = useState('COMPANY');
  const [description, setDescription] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);

  const query = useQuery({
    queryKey: ['holidays', year],
    queryFn: async () => (await api.get<Holiday[]>('/holidays', { year })).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/holidays', { name, date, type, description: description || undefined }),
    onSuccess: () => {
      toast.success('Holiday added');
      setOpen(false);
      setName('');
      setDate('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['holidays'] });
    },
    onError: (err) => toast.error('Failed to add holiday', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/holidays/${id}`),
    onSuccess: () => {
      toast.success('Holiday removed');
      void queryClient.invalidateQueries({ queryKey: ['holidays'] });
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err)),
  });

  const columns: Column<Holiday>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'name', header: 'Holiday', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'type', header: 'Category', render: (r) => <Badge variant="outline">{r.type}</Badge> },
    { key: 'description', header: 'Notes', render: (r) => r.description ?? '—' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        canDelete ? (
          <Button variant="ghost" size="icon-sm" className="text-danger" onClick={() => setDeleteTarget(r)}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Company Holidays"
        description="Configured holidays integrate automatically with attendance and leave working-day calculations."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Add holiday
            </Button>
          ) : null
        }
      />

      <Card>
        <Toolbar>
          <EntitySelect
            value={year}
            onValueChange={setYear}
            options={['2025', '2026', '2027'].map((y) => ({ value: y, label: `Year ${y}` }))}
            className="w-40"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No holidays configured for this year"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add company holiday</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Holiday name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Republic Day" />
            </Field>
            <Field label="Date" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Type">
              <EntitySelect
                value={type}
                onValueChange={setType}
                options={TYPES.map((t) => ({ value: t, label: t }))}
              />
            </Field>
            <Field label="Description">
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!name.trim() || !date || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? 'holiday'}?`}
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
