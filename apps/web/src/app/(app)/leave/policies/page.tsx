'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { useLeaveTypeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface LeavePolicyRow {
  id: string;
  name: string;
  annualEntitlement: string;
  accrualFrequency: string;
  allowCarryForward: boolean;
  maxCarryForward: string;
  requiresHrApproval: boolean;
  isActive: boolean;
  leaveType?: { name: string; code: string };
}

export default function LeavePoliciesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const leaveTypes = useLeaveTypeOptions();
  const canCreate = Boolean(hasPermission(me, 'leave', 'CREATE'));

  const [open, setOpen] = useState(false);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [name, setName] = useState('');
  const [annualEntitlement, setAnnualEntitlement] = useState('12');
  const [accrualFrequency, setAccrualFrequency] = useState('MONTHLY');
  const [allowCarryForward, setAllowCarryForward] = useState(false);
  const [maxCarryForward, setMaxCarryForward] = useState('0');
  const [requiresHrApproval, setRequiresHrApproval] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());

  const query = useQuery({
    queryKey: ['leave', 'policies'],
    queryFn: async () => (await api.get<LeavePolicyRow[]>('/leave/policies')).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/leave/policies', {
        leaveTypeId,
        name,
        annualEntitlement,
        accrualFrequency,
        allowCarryForward,
        maxCarryForward,
        requiresHrApproval,
        effectiveFrom,
      }),
    onSuccess: () => {
      toast.success('Leave policy created');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['leave', 'policies'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const columns: Column<LeavePolicyRow>[] = [
    { key: 'name', header: 'Policy', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'type', header: 'Leave type', render: (r) => r.leaveType?.name ?? '—' },
    { key: 'annualEntitlement', header: 'Annual days', align: 'right', render: (r) => Number(r.annualEntitlement).toFixed(1) },
    { key: 'accrualFrequency', header: 'Accrual', render: (r) => <Badge variant="outline">{r.accrualFrequency}</Badge> },
    {
      key: 'carryForward',
      header: 'Carry forward',
      render: (r) => (r.allowCarryForward ? `Up to ${Number(r.maxCarryForward).toFixed(0)}d` : 'No'),
    },
    { key: 'hr', header: 'HR approval', render: (r) => (r.requiresHrApproval ? 'Required' : 'Manager only') },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Leave Management"
        title="Leave Policies"
        description="Configure leave entitlements, monthly/annual accruals, carry-forward limits, and approval rules."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> New policy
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
          emptyTitle="No leave policies configured"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create leave policy</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Leave type" required>
              <EntitySelect value={leaveTypeId} onValueChange={setLeaveTypeId} options={leaveTypes} placeholder="Select type" />
            </Field>
            <Field label="Policy name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Standard Annual Policy" />
            </Field>
            <Field label="Annual entitlement (days)" required>
              <Input type="number" step="0.5" value={annualEntitlement} onChange={(e) => setAnnualEntitlement(e.target.value)} />
            </Field>
            <Field label="Accrual frequency">
              <EntitySelect
                value={accrualFrequency}
                onValueChange={setAccrualFrequency}
                options={['ANNUAL', 'QUARTERLY', 'MONTHLY', 'NONE'].map((f) => ({ value: f, label: f }))}
              />
            </Field>
            <Field label="Effective from" required>
              <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            </Field>
            <Field label="Max carry forward">
              <Input type="number" value={maxCarryForward} disabled={!allowCarryForward} onChange={(e) => setMaxCarryForward(e.target.value)} />
            </Field>
          </FormGrid>
          <div className="mt-2 space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allowCarryForward} onChange={(e) => setAllowCarryForward(e.target.checked)} />
              Allow unused leave carry-forward
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={requiresHrApproval} onChange={(e) => setRequiresHrApproval(e.target.checked)} />
              Require second-stage HR approval
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!leaveTypeId || !name.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Saving…' : 'Save policy'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
