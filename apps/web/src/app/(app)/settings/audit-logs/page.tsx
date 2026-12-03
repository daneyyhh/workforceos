'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import type { PaginationMeta } from '@workforceos/shared';

interface AuditRow {
  id: string;
  actorEmail?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export default function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ['audit-logs', page, debounced, entityType],
    queryFn: async () => {
      const res = await api.get<AuditRow[]>('/audit-logs', {
        page,
        limit: 25,
        search: debounced || undefined,
        entityType: entityType || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const columns: Column<AuditRow>[] = [
    { key: 'createdAt', header: 'Timestamp (IST)', render: (r) => formatDateTime(r.createdAt) },
    {
      key: 'actorEmail',
      header: 'Actor',
      render: (r) => (
        <div>
          <p className="font-medium text-foreground">
            {r.actorName || r.actorEmail || 'System'}
            {r.actorRole ? <span className="ml-1.5 text-2xs text-primary"> ({r.actorRole})</span> : null}
          </p>
          {r.actorEmail && r.actorName && r.actorName !== r.actorEmail ? (
            <p className="text-2xs text-muted-foreground">{r.actorEmail}</p>
          ) : null}
        </div>
      ),
    },
    { key: 'action', header: 'Action', render: (r) => <Badge variant="outline">{r.action}</Badge> },
    { key: 'entityType', header: 'Entity' },
    { key: 'entityId', header: 'Entity ID', render: (r) => <span className="font-mono text-2xs">{r.entityId ?? '—'}</span> },
    { key: 'ipAddress', header: 'IP', render: (r) => r.ipAddress ?? '—' },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Security & Governance"
        title="Audit Logs"
        description="Immutable, secret-redacted trail of authentication, RBAC, HR, and payroll changes."
      />
      <Card>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search actor or action…" />
          <Input
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            placeholder="Filter entity (e.g. PayrollRun)"
            className="w-56"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No audit events found"
        />
      </Card>
    </div>
  );
}
