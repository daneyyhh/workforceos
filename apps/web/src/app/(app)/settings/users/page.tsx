'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, KeyRound, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useEmployeeOptions, useRoleOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { AppUser } from '@/lib/types';
import { fullName } from '@/lib/utils';
import type { PaginationMeta } from '@workforceos/shared';

interface UserActivityItem {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
}

export default function UsersSettingsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const roles = useRoleOptions();
  const employees = useEmployeeOptions();
  const canCreate = Boolean(hasPermission(me, 'users', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'users', 'UPDATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [createRoleId, setCreateRoleId] = useState('');
  const [createEmployeeId, setCreateEmployeeId] = useState('');

  const [editUser, setEditUser] = useState<AppUser | null>(null);
  const [editStatus, setEditStatus] = useState('ACTIVE');
  const [editRoleId, setEditRoleId] = useState('');

  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [activityUser, setActivityUser] = useState<AppUser | null>(null);

  const query = useQuery({
    queryKey: ['users', page, debounced],
    queryFn: async () => {
      const res = await api.get<AppUser[]>('/users', { page, limit: 20, search: debounced || undefined });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const activityQuery = useQuery({
    queryKey: ['users', activityUser?.id, 'activity'],
    queryFn: async () => (await api.get<UserActivityItem[]>(`/users/${activityUser!.id}/activity`)).data,
    enabled: Boolean(activityUser),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/users', {
        email,
        password,
        roleId: createRoleId,
        employeeId: createEmployeeId || undefined,
      }),
    onSuccess: () => {
      toast.success('User account created');
      setCreateOpen(false);
      setEmail('');
      setPassword('');
      setCreateRoleId('');
      setCreateEmployeeId('');
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.patch(`/users/${editUser!.id}`, {
        status: editStatus,
        roleId: editRoleId,
      }),
    onSuccess: () => {
      toast.success('User role and status updated');
      setEditUser(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error('Update failed', getErrorMessage(err)),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      api.post(`/users/${resetUser!.id}/reset-password`, {
        newPassword,
        mustChangePassword: true,
      }),
    onSuccess: () => {
      toast.success('Password reset and active sessions invalidated');
      setResetUser(null);
      setNewPassword('');
    },
    onError: (err) => toast.error('Password reset failed', getErrorMessage(err)),
  });

  const columns: Column<AppUser>[] = [
    { key: 'email', header: 'Email', render: (r) => <span className="font-medium">{r.email}</span> },
    {
      key: 'employee',
      header: 'Display Name / Employee',
      render: (r) => (r.employee ? `${fullName(r.employee)} (${r.employee.employeeCode})` : '—'),
    },
    {
      key: 'role',
      header: 'Assigned role',
      render: (r) => {
        const assigned = r.role ?? r.userRoles?.[0]?.role;
        return assigned ? <Badge variant="secondary">{assigned.name}</Badge> : <span className="text-muted-foreground">—</span>;
      },
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'lastLoginAt', header: 'Last login', render: (r) => formatDateTime(r.lastLoginAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setActivityUser(r)}
            aria-label="View activity"
            title="View user activity"
          >
            <History className="h-3.5 w-3.5" />
          </Button>
          {canUpdate ? (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setResetUser(r);
                  setNewPassword('');
                }}
                aria-label="Reset password"
                title="Reset password"
              >
                <KeyRound className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setEditUser(r);
                  setEditStatus(r.status);
                  setEditRoleId(r.role?.id ?? r.userRoles?.[0]?.role.id ?? '');
                }}
                aria-label="Edit user"
                title="Edit user role & status"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="User Accounts"
        description="Assign one primary role per user, link employee profiles, deactivate access, and audit login activity."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New user
            </Button>
          ) : null
        }
      />

      <Card>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search email or employee…" />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
        />
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create user account</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Email" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Initial password" required><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <Field label="Role" required><EntitySelect value={createRoleId} onValueChange={setCreateRoleId} options={roles} placeholder="Select primary role" /></Field>
            <Field label="Link employee (optional)"><EntitySelect value={createEmployeeId} onValueChange={setCreateEmployeeId} options={employees} placeholder="Unlinked or select employee" /></Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!email || password.length < 8 || !createRoleId || createMutation.isPending} onClick={() => createMutation.mutate()}>
              Create user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit user — {editUser?.employee ? `${fullName(editUser.employee)} (${editUser.email})` : editUser?.email}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Account status">
              <EntitySelect
                value={editStatus}
                onValueChange={setEditStatus}
                options={['ACTIVE', 'INACTIVE', 'LOCKED'].map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="Primary role" required>
              <EntitySelect
                value={editRoleId}
                onValueChange={setEditRoleId}
                options={roles}
                placeholder="Select primary role"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Changing a user’s role or deactivating the account immediately invalidates active sessions.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button disabled={!editRoleId || updateMutation.isPending} onClick={() => updateMutation.mutate()}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(resetUser)} onOpenChange={(o) => !o && setResetUser(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reset password — {resetUser?.email}</DialogTitle></DialogHeader>
          <Field label="Temporary password (min 8 characters)" required>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new temporary password"
            />
          </Field>
          <p className="text-xs text-muted-foreground">
            The user will be required to change this password on their next sign-in and all active sessions will be revoked.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetUser(null)}>Cancel</Button>
            <Button disabled={newPassword.length < 8 || resetPasswordMutation.isPending} onClick={() => resetPasswordMutation.mutate()}>
              Reset password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(activityUser)} onOpenChange={(o) => !o && setActivityUser(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Recent activity — {activityUser?.employee ? `${fullName(activityUser.employee)} (${activityUser.email})` : activityUser?.email}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {activityQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading activity…</p>
            ) : (activityQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No audited activity recorded for this account yet.</p>
            ) : (
              (activityQuery.data ?? []).map((entry) => (
                <div key={entry.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                  <div>
                    <p className="font-medium text-foreground">{entry.action}</p>
                    <p className="text-muted-foreground">{entry.entityType}</p>
                  </div>
                  <span className="text-muted-foreground">{formatDateTime(entry.createdAt)}</span>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActivityUser(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
