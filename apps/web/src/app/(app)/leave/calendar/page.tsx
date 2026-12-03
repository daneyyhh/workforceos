'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Toolbar } from '@/components/ui/filters';
import { Input } from '@/components/ui/input';
import { PageHeader, EmptyState, ErrorState } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Holiday, LeaveRequest } from '@/lib/types';

export default function LeaveCalendarPage() {
  const now = new Date();
  const [fromDate, setFromDate] = useState(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10),
  );
  const [toDate, setToDate] = useState(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10),
  );

  const query = useQuery({
    queryKey: ['leave', 'calendar', fromDate, toDate],
    queryFn: async () =>
      (await api.get<{ approvedLeaves: LeaveRequest[]; holidays: Holiday[] }>('/leave/calendar', { fromDate, toDate }))
        .data,
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Leave Management"
        title="Leave & Holiday Calendar"
        description="Upcoming approved employee absences and company holidays across the selected window."
      />

      <Card>
        <Toolbar>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
        </Toolbar>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Approved Leaves</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(query.data?.approvedLeaves ?? []).length === 0 ? (
                <EmptyState title="No approved leaves in range" />
              ) : (
                query.data?.approvedLeaves.map((l) => (
                  <div key={l.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <div>
                      <p className="text-sm font-medium">{l.employee?.firstName} {l.employee?.lastName}</p>
                      <p className="text-xs text-muted-foreground">
                        {l.leaveType?.name} · {formatDate(l.startDate)} → {formatDate(l.endDate)} ({Number(l.totalDays).toFixed(1)}d)
                      </p>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Holidays in Period</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(query.data?.holidays ?? []).length === 0 ? (
                <EmptyState title="No company holidays in range" />
              ) : (
                query.data?.holidays.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <div>
                      <p className="text-sm font-medium">{h.name}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(h.date)}</p>
                    </div>
                    <Badge variant="outline">{h.type}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
