'use client';

import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

interface AllocRow {
  id: string;
  allocatedAt: string;
  returnedAt?: string | null;
  conditionOnIssue: string;
  conditionOnReturn?: string | null;
  asset: { assetTag: string; name: string; category?: { name: string } };
  employee: { employeeCode: string; firstName: string; lastName: string };
}

export default function AssetAllocationsPage() {
  const query = useQuery({
    queryKey: ['assets', 'allocations'],
    queryFn: async () => (await api.get<AllocRow[]>('/assets/allocations')).data,
  });

  const columns: Column<AllocRow>[] = [
    { key: 'tag', header: 'Asset Tag', render: (r) => r.asset.assetTag },
    { key: 'name', header: 'Asset', render: (r) => <span className="font-medium">{r.asset.name}</span> },
    { key: 'employee', header: 'Employee', render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` },
    { key: 'allocatedAt', header: 'Issued on', render: (r) => formatDateTime(r.allocatedAt) },
    { key: 'returnedAt', header: 'Returned on', render: (r) => (r.returnedAt ? formatDateTime(r.returnedAt) : 'Active') },
    {
      key: 'state',
      header: 'Status',
      render: (r) => <StatusBadge status={r.returnedAt ? 'COMPLETED' : 'ALLOCATED'} />,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Asset Allocation History"
        description="Complete chronological chain of custody for all corporate assets."
      />
      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No asset allocations recorded"
        />
      </Card>
    </div>
  );
}
