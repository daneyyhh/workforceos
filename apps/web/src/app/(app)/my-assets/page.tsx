'use client';

import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

interface MyAlloc {
  id: string;
  allocatedAt: string;
  returnedAt?: string | null;
  conditionOnIssue: string;
  asset: { assetTag: string; name: string; serialNumber: string; category?: { name: string } };
}

export default function MyAssetsPage() {
  const query = useQuery({
    queryKey: ['assets', 'my'],
    queryFn: async () => (await api.get<MyAlloc[]>('/assets/my')).data,
  });

  const columns: Column<MyAlloc>[] = [
    { key: 'tag', header: 'Asset tag', render: (r) => r.asset.assetTag },
    { key: 'name', header: 'Asset', render: (r) => <span className="font-medium">{r.asset.name}</span> },
    { key: 'category', header: 'Category', render: (r) => r.asset.category?.name ?? '—' },
    { key: 'serial', header: 'Serial number', render: (r) => r.asset.serialNumber },
    { key: 'allocatedAt', header: 'Assigned on', render: (r) => formatDateTime(r.allocatedAt) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.returnedAt ? 'COMPLETED' : 'ALLOCATED'} />,
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Self Service"
        title="My Assigned Assets"
        description="Hardware, workstations, and equipment issued to you."
      />
      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No assets currently assigned to you"
        />
      </Card>
    </div>
  );
}
