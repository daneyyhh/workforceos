'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Plus, RotateCcw, UserPlus, Wrench } from 'lucide-react';
import Link from 'next/link';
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
import { formatCurrency, todayIso } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Asset } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

interface AssetRow extends Asset {
  allocations?: Array<{
    id: string;
    employee: { id: string; employeeCode: string; firstName: string; lastName: string };
  }>;
}

const ASSET_STATUSES = ['AVAILABLE', 'ALLOCATED', 'MAINTENANCE', 'RETIRED'];
const CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'];

export default function AssetsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canCreate = Boolean(hasPermission(me, 'assets', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'assets', 'UPDATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [assetTag, setAssetTag] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('');

  const [allocTarget, setAllocTarget] = useState<AssetRow | null>(null);
  const [allocEmployeeId, setAllocEmployeeId] = useState('');

  const [returnTarget, setReturnTarget] = useState<{ allocationId: string; assetName: string } | null>(null);
  const [returnCondition, setReturnCondition] = useState('GOOD');

  const [maintTarget, setMaintTarget] = useState<AssetRow | null>(null);
  const [maintDesc, setMaintDesc] = useState('');
  const [maintCost, setMaintCost] = useState('');

  const catQuery = useQuery({
    queryKey: ['assets', 'categories'],
    queryFn: async () => (await api.get<Array<{ id: string; name: string }>>('/assets/categories')).data,
  });

  const assetsQuery = useQuery({
    queryKey: ['assets', 'list', page, debounced, statusFilter],
    queryFn: async () => {
      const res = await api.get<AssetRow[]>('/assets', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: statusFilter || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/assets', {
        assetTag,
        name,
        categoryId,
        brand: brand || undefined,
        serialNumber,
        purchaseCost: purchaseCost || undefined,
      }),
    onSuccess: () => {
      toast.success('Asset registered');
      setCreateOpen(false);
      setAssetTag('');
      setName('');
      setSerialNumber('');
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err) => toast.error('Registration failed', getErrorMessage(err)),
  });

  const allocMutation = useMutation({
    mutationFn: () => api.post(`/assets/${allocTarget!.id}/allocate`, { employeeId: allocEmployeeId }),
    onSuccess: () => {
      toast.success('Asset allocated');
      setAllocTarget(null);
      setAllocEmployeeId('');
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err) => toast.error('Allocation failed', getErrorMessage(err)),
  });

  const returnMutation = useMutation({
    mutationFn: () =>
      api.post(`/assets/allocations/${returnTarget!.allocationId}/return`, {
        conditionOnReturn: returnCondition,
      }),
    onSuccess: () => {
      toast.success('Asset returned');
      setReturnTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err) => toast.error('Return failed', getErrorMessage(err)),
  });

  const maintMutation = useMutation({
    mutationFn: () =>
      api.post(`/assets/${maintTarget!.id}/maintenance`, {
        reportedAt: todayIso(),
        cost: maintCost || undefined,
        description: maintDesc,
      }),
    onSuccess: () => {
      toast.success('Maintenance logged');
      setMaintTarget(null);
      setMaintDesc('');
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err) => toast.error('Failed to log maintenance', getErrorMessage(err)),
  });

  const columns: Column<AssetRow>[] = [
    { key: 'assetTag', header: 'Tag', render: (r) => <Badge variant="secondary">{r.assetTag}</Badge> },
    {
      key: 'name',
      header: 'Asset',
      render: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <p className="text-2xs text-muted-foreground">
            {r.category?.name ?? '—'} · S/N {r.serialNumber}
          </p>
        </div>
      ),
    },
    { key: 'condition', header: 'Condition' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'assignee',
      header: 'Allocated to',
      render: (r) => {
        const active = r.allocations?.[0];
        return active ? `${active.employee.firstName} ${active.employee.lastName}` : '—';
      },
    },
    { key: 'purchaseCost', header: 'Value', align: 'right', render: (r) => formatCurrency(r.purchaseCost) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const active = r.allocations?.[0];
        return canUpdate ? (
          <div className="flex justify-end gap-1">
            {r.status === 'AVAILABLE' ? (
              <Button size="sm" variant="outline" onClick={() => setAllocTarget(r)}>
                <UserPlus className="h-3.5 w-3.5" /> Allocate
              </Button>
            ) : null}
            {r.status === 'ALLOCATED' && active ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReturnTarget({ allocationId: active.id, assetName: r.name })}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Return
              </Button>
            ) : null}
            {r.status === 'AVAILABLE' ? (
              <Button size="icon-sm" variant="ghost" onClick={() => setMaintTarget(r)} aria-label="Log maintenance">
                <Wrench className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        ) : null;
      },
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Asset Inventory"
        description="Track company hardware, prevent concurrent double-allocation, and audit full custody history."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/assets/allocations">
                <ArrowRightLeft className="h-4 w-4" /> Allocation history
              </Link>
            </Button>
            {canCreate ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Register asset
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search tag, name, S/N…" />
          <EntitySelect
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={ASSET_STATUSES.map((s) => ({ value: s, label: s }))}
            placeholder="All statuses"
            allowEmpty
            className="w-40"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={assetsQuery.data?.rows ?? []}
          loading={assetsQuery.isLoading}
          error={assetsQuery.isError ? getErrorMessage(assetsQuery.error) : null}
          onRetry={() => void assetsQuery.refetch()}
          meta={assetsQuery.data?.meta}
          onPageChange={setPage}
          emptyTitle="No assets found"
        />
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Register company asset</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Asset tag" required><Input value={assetTag} onChange={(e) => setAssetTag(e.target.value.toUpperCase())} placeholder="WOS-LAP-010" /></Field>
            <Field label="Category" required>
              <EntitySelect
                value={categoryId}
                onValueChange={setCategoryId}
                options={(catQuery.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
                placeholder="Select category"
              />
            </Field>
            <Field label="Asset name" required className="sm:col-span-2"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="MacBook Pro 14 M4" /></Field>
            <Field label="Brand"><Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Apple" /></Field>
            <Field label="Serial number" required><Input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} /></Field>
            <Field label="Purchase cost (INR)"><Input type="number" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} /></Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!assetTag || !name || !categoryId || !serialNumber || createMutation.isPending} onClick={() => createMutation.mutate()}>
              Register asset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(allocTarget)} onOpenChange={(o) => !o && setAllocTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Allocate {allocTarget?.name}</DialogTitle></DialogHeader>
          <Field label="Assign to employee" required>
            <EntitySelect value={allocEmployeeId} onValueChange={setAllocEmployeeId} options={employees} placeholder="Select employee" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAllocTarget(null)}>Cancel</Button>
            <Button disabled={!allocEmployeeId || allocMutation.isPending} onClick={() => allocMutation.mutate()}>
              Allocate asset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(returnTarget)} onOpenChange={(o) => !o && setReturnTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Return {returnTarget?.assetName}</DialogTitle></DialogHeader>
          <Field label="Condition on return" required>
            <EntitySelect
              value={returnCondition}
              onValueChange={setReturnCondition}
              options={CONDITIONS.map((c) => ({ value: c, label: c }))}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnTarget(null)}>Cancel</Button>
            <Button disabled={returnMutation.isPending} onClick={() => returnMutation.mutate()}>
              Confirm return
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(maintTarget)} onOpenChange={(o) => !o && setMaintTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log maintenance for {maintTarget?.name}</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Issue / Service description" required>
              <Input value={maintDesc} onChange={(e) => setMaintDesc(e.target.value)} placeholder="Battery replacement" />
            </Field>
            <Field label="Estimated cost (INR)">
              <Input type="number" value={maintCost} onChange={(e) => setMaintCost(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMaintTarget(null)}>Cancel</Button>
            <Button disabled={!maintDesc.trim() || maintMutation.isPending} onClick={() => maintMutation.mutate()}>
              Log maintenance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
