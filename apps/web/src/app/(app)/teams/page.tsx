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
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { useDepartmentOptions, useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Team } from '@/lib/types';

interface TeamRow extends Team {
  members?: Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>;
}

export default function TeamsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useDepartmentOptions();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'organization', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'organization', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'organization', 'DELETE'));

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TeamRow | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [description, setDescription] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<TeamRow | null>(null);

  const query = useQuery({
    queryKey: ['teams'],
    queryFn: async () => (await api.get<TeamRow[]>('/organization/teams')).data,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.patch(`/organization/teams/${editing.id}`, {
            name,
            departmentId,
            leadId: leadId || null,
            description: description || undefined,
            memberIds,
          })
        : api.post('/organization/teams', {
            code,
            name,
            departmentId,
            leadId: leadId || null,
            description: description || undefined,
          }),
    onSuccess: () => {
      toast.success(editing ? 'Team updated' : 'Team created');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/organization/teams/${id}`),
    onSuccess: () => {
      toast.success('Team deleted');
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err)),
  });

  const columns: Column<TeamRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Team', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'department', header: 'Department', render: (r) => r.department?.name ?? '—' },
    {
      key: 'lead',
      header: 'Team lead',
      render: (r) => (r.lead ? `${r.lead.firstName} ${r.lead.lastName}` : '—'),
    },
    { key: 'members', header: 'Members', align: 'right', render: (r) => r.members?.length ?? 0 },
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
                setName(r.name);
                setDepartmentId(r.departmentId);
                setLeadId(r.lead?.id ?? '');
                setDescription(r.description ?? '');
                setMemberIds((r.members ?? []).map((m) => m.id));
                setOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="ghost" size="icon-sm" className="text-danger" onClick={() => setDeleteTarget(r)}>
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
        title="Teams"
        description="Organize functional teams, team leaders, and employee allocations."
        actions={
          canCreate ? (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setCode('');
                setName('');
                setDepartmentId('');
                setLeadId('');
                setDescription('');
                setMemberIds([]);
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> New team
            </Button>
          ) : null
        }
      />

      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No teams configured"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit team & members' : 'Create team'}</DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            {!editing ? (
              <Field label="Team code" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CORE_PLAT" />
              </Field>
            ) : null}
            <Field label="Team name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Core Platform" />
            </Field>
            <Field label="Department" required>
              <EntitySelect
                value={departmentId}
                onValueChange={setDepartmentId}
                options={departments}
                placeholder="Select department"
              />
            </Field>
            <Field label="Team lead">
              <EntitySelect
                value={leadId}
                onValueChange={setLeadId}
                options={employees}
                placeholder="Select team lead"
                allowEmpty
              />
            </Field>
          </FormGrid>
          <Field label="Description" className="mt-2">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {editing ? (
            <Field label="Allocated team members" className="mt-2">
              <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
                {employees.map((emp) => {
                  const checked = memberIds.includes(emp.value);
                  return (
                    <label key={emp.value} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setMemberIds((prev) =>
                            e.target.checked ? [...prev, emp.value] : prev.filter((id) => id !== emp.value),
                          );
                        }}
                      />
                      <span>{emp.label}</span>
                    </label>
                  );
                })}
              </div>
            </Field>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim() || !departmentId || (!editing && !code.trim()) || saveMutation.isPending}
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
        title={`Delete ${deleteTarget?.name ?? 'team'}?`}
        description="Only teams without assigned members can be removed."
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
