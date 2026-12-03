'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';

const KEYS = [
  { key: 'emailEnabled', label: 'Email notifications (BullMQ / SMTP)' },
  { key: 'inAppEnabled', label: 'In-app real-time notifications' },
  { key: 'birthdayReminders', label: 'Upcoming birthday reminders' },
  { key: 'anniversaryReminders', label: 'Work anniversary reminders' },
  { key: 'probationReminders', label: 'Probation end reminders' },
  { key: 'documentExpiryReminders', label: 'Document expiry alerts' },
  { key: 'attendanceReminders', label: 'Attendance check-in/out reminders' },
];

export default function NotificationSettingsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = Boolean(hasPermission(me, 'settings', 'UPDATE'));

  const [config, setConfig] = useState<Record<string, boolean>>({});

  const query = useQuery({
    queryKey: ['settings', 'notifications'],
    queryFn: async () => (await api.get<Record<string, boolean>>('/settings/notifications')).data,
  });

  useEffect(() => {
    if (query.data) setConfig(query.data);
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () => api.patch('/settings/notifications', config),
    onSuccess: () => {
      toast.success('Notification settings saved');
      void queryClient.invalidateQueries({ queryKey: ['settings', 'notifications'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  if (query.isLoading) return <div className="page-shell"><Skeleton className="h-64 w-full rounded-xl" /></div>;
  if (query.isError) return <div className="page-shell"><ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /></div>;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Notification Settings"
        description="Control automated HR alerts and delivery channels across the organization."
        actions={
          canUpdate ? (
            <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              <Save className="h-4 w-4" /> Save preferences
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader><CardTitle>Automated Channels & Triggers</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {KEYS.map((item) => (
            <label key={item.key} className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-sm">
              <span>{item.label}</span>
              <input
                type="checkbox"
                disabled={!canUpdate}
                checked={Boolean(config[item.key])}
                onChange={(e) => setConfig((c) => ({ ...c, [item.key]: e.target.checked }))}
              />
            </label>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
