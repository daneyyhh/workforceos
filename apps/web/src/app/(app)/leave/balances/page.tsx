'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';
import type { LeaveBalance } from '@/lib/types';

interface BalanceRow extends LeaveBalance {
  employee?: { id: string; employeeCode: string; firstName: string; lastName: string };
}

export default function LeaveBalancesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canProcess = Boolean(hasPermission(me, 'leave', 'PROCESS'));

  const [year, setYear] = useState(String(new Date().getFullYear()));

  const query = useQuery({
    queryKey: ['leave', 'balances', year],
    queryFn: async () => (await api.get<BalanceRow[]>('/leave/balances', { year })).data,
  });

  const accrualMutation = useMutation({
    mutationFn: () => {
      const now = new Date();
      return api.post('/leave/accrual/run', { year: Number(year), month: now.getMonth() + 1 });
    },
    onSuccess: (res: any) => {
      toast.success('Monthly accrual processed', `${res.creditedCount ?? 0} balance(s) credited.`);
      void queryClient.invalidateQueries({ queryKey: ['leave'] });
    },
    onError: (err) => toast.error('Accrual failed', getErrorMessage(err)),
  });

  const columns: Column<BalanceRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : '—'),
    },
    { key: 'leaveType', header: 'Leave type', render: (r) => r.leaveType?.name ?? '—' },
    { key: 'allocatedDays', header: 'Allocated', align: 'right', render: (r) => Number(r.allocatedDays).toFixed(1) },
    { key: 'usedDays', header: 'Used', align: 'right', render: (r) => Number(r.usedDays).toFixed(1) },
    { key: 'pendingDays', header: 'Pending', align: 'right', render: (r) => Number(r.pendingDays).toFixed(1) },
    {
      key: 'availableDays',
      header: 'Available',
      align: 'right',
      render: (r) => <span className="font-semibold text-primary">{Number(r.availableDays).toFixed(1)}</span>,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Leave Management"
        title="Leave Balances"
        description="Employee leave entitlement ledger, pending reservations, and idempotent monthly accruals."
        actions={
          canProcess ? (
            <Button size="sm" disabled={accrualMutation.isPending} onClick={() => accrualMutation.mutate()}>
              <RefreshCw className="h-4 w-4" /> Run monthly accrual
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
            className="w-36"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No leave balances found"
        />
      </Card>
    </div>
  );
}
