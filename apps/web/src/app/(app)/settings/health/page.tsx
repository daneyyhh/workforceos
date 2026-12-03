'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCcw } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';

interface HealthPayload {
  status: string;
  service: string;
  version: string;
  database: string;
  uptimeSeconds: number;
  timestamp: string;
}

export default function SystemHealthPage() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.get<HealthPayload>('/health')).data,
  });

  if (query.isLoading) return <div className="page-shell"><Skeleton className="h-44 w-full rounded-xl" /></div>;
  if (query.isError || !query.data) return <div className="page-shell"><ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /></div>;

  const h = query.data;
  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Infrastructure"
        title="System Health"
        description="Live readiness probe for API service and PostgreSQL connectivity."
        actions={
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            <RefreshCcw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="API Status" value={<StatusBadge status={h.status === 'ok' ? 'ACTIVE' : 'INACTIVE'} />} />
        <StatCard label="PostgreSQL" value={h.database} accent={h.database === 'connected' ? 'success' : 'danger'} />
        <StatCard label="Version" value={`v${h.version}`} />
        <StatCard label="Uptime" value={`${h.uptimeSeconds}s`} />
      </div>
    </div>
  );
}
