'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntitySelect } from '@/components/ui/entity-select';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';
import type { Permission, PermissionScope, Role } from '@/lib/types';

export default function RolesPermissionsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = Boolean(hasPermission(me, 'roles', 'UPDATE'));

  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftGrants, setDraftGrants] = useState<Record<string, PermissionScope>>({});
  const [dirty, setDirty] = useState(false);

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: async () => (await api.get<Role[]>('/roles')).data,
  });

  const permsQuery = useQuery({
    queryKey: ['permissions'],
    queryFn: async () => (await api.get<Permission[]>('/roles/permissions')).data,
  });

  const roles = rolesQuery.data ?? [];
  const activeRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;
  const isLockedHrAdmin = activeRole?.code === 'HR_ADMIN';

  function selectRole(role: Role) {
    setSelectedRoleId(role.id);
    const next: Record<string, PermissionScope> = {};
    for (const rp of role.rolePermissions ?? []) {
      next[rp.permissionId] = rp.scope;
    }
    setDraftGrants(next);
    setDirty(false);
  }

  const currentGrants: Record<string, PermissionScope> = dirty
    ? draftGrants
    : Object.fromEntries((activeRole?.rolePermissions ?? []).map((rp) => [rp.permissionId, rp.scope]));

  const savePermsMutation = useMutation({
    mutationFn: () => {
      const permissions = Object.entries(currentGrants).map(([permissionId, scope]) => ({
        permissionId,
        scope,
      }));
      return api.put(`/roles/${activeRole!.id}/permissions`, { permissions });
    },
    onSuccess: () => {
      toast.success('Role permissions saved');
      setDirty(false);
      void queryClient.invalidateQueries({ queryKey: ['roles'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const groupedPerms = (permsQuery.data ?? []).reduce<Record<string, Permission[]>>((acc, p) => {
    acc[p.module] = acc[p.module] ?? [];
    acc[p.module].push(p);
    return acc;
  }, {});

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Administration & RBAC"
        title="Roles & Permissions"
        description="WorkforceOS uses a fixed four-role authorization architecture (HR Admin, Finance, Manager, Employee) enforced across API guards and UI routes."
        actions={<Badge variant="outline">4 System Roles</Badge>}
      />

      <Alert variant="info">
        Four-role policy: HR Admin holds immutable full access across WorkforceOS. Custom role creation is disabled; Finance, Manager, and Employee module scopes may be fine-tuned below.
      </Alert>

      {rolesQuery.isLoading || permsQuery.isLoading ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : rolesQuery.isError ? (
        <ErrorState message={getErrorMessage(rolesQuery.error)} onRetry={() => void rolesQuery.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader><CardTitle className="text-sm">Predefined Roles</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectRole(r)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    activeRole?.id === r.id
                      ? 'border-primary bg-primary-muted/40 font-medium text-primary'
                      : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <span>{r.name}</span>
                  <Badge variant="outline">{r.code}</Badge>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" /> {activeRole?.name ?? 'Select Role'}
                  {isLockedHrAdmin ? (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="h-3 w-3" /> Full access locked
                    </Badge>
                  ) : null}
                </CardTitle>
                <p className="text-xs text-muted-foreground">{activeRole?.description}</p>
              </div>
              {canUpdate && activeRole && !isLockedHrAdmin ? (
                <Button size="sm" disabled={!dirty || savePermsMutation.isPending} onClick={() => savePermsMutation.mutate()}>
                  <Save className="h-4 w-4" /> Save matrix
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              {Object.entries(groupedPerms).map(([moduleName, perms]) => (
                <div key={moduleName} className="rounded-lg border border-border p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground">{moduleName.replaceAll('_', ' ')}</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {perms.map((p) => {
                      const scope = currentGrants[p.id] ?? '';
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-2 rounded border border-border/70 px-2.5 py-1.5">
                          <span className="text-xs font-medium">{p.action}</span>
                          <EntitySelect
                            value={scope}
                            disabled={!canUpdate || isLockedHrAdmin}
                            onValueChange={(nextScope) => {
                              const copy = { ...currentGrants };
                              if (!nextScope) delete copy[p.id];
                              else copy[p.id] = nextScope as PermissionScope;
                              setDraftGrants(copy);
                              setDirty(true);
                            }}
                            options={['ALL', 'DEPARTMENT', 'TEAM', 'SELF'].map((s) => ({ value: s, label: s }))}
                            placeholder="None"
                            allowEmpty
                            className="h-7 w-28 text-xs"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
