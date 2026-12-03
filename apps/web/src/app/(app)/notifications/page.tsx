'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import type { Notification } from '@/lib/types';
import type { PaginationMeta } from '@workforceos/shared';

export default function NotificationsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: async () => {
      const res = await api.get<Notification[]>('/notifications', { page, limit: 25 });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.post('/notifications/read-all', {}),
    onSuccess: () => {
      toast.success('All notifications marked read');
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`, {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Updates"
        title="Notifications"
        description="Real-time alerts for leave approvals, payroll slips, birthdays, probation, and document expiry."
        actions={
          <Button variant="outline" size="sm" onClick={() => markAllMutation.mutate()}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-primary" /> Inbox</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {query.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : query.isError ? (
            <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (query.data?.rows ?? []).length === 0 ? (
            <EmptyState title="No notifications yet" description="You are all caught up." />
          ) : (
            (query.data?.rows ?? []).map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 ${
                  !n.readAt ? 'border-primary/40 bg-primary-muted/20' : 'border-border'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{n.title}</p>
                    <Badge variant="outline">{n.category}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                  <p className="text-2xs text-muted-foreground">{relativeTime(n.createdAt)}</p>
                </div>
                {!n.readAt ? (
                  <Button size="sm" variant="ghost" onClick={() => markReadMutation.mutate(n.id)}>
                    Mark read
                  </Button>
                ) : null}
              </div>
            ))
          )}
          {query.data?.meta && query.data.meta.totalPages > 1 ? (
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= query.data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
