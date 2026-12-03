'use client';

import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { primaryRole, roleAccessLevel } from '@/lib/permissions';
import { fullName } from '@/lib/utils';

export default function ChangePasswordPage() {
  const { me } = useAuth();
  const toast = useToast();
  const displayName = me?.employee ? fullName(me.employee) : me?.email ?? '—';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => {
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match');
      return;
    }
    setError(null);
    mutation.mutate();
  }

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Account Settings"
        title="Account & Password Settings"
        description="Review your authenticated account details and update your WorkforceOS login credentials."
      />
      <Card className="max-w-lg">
        <CardContent className="space-y-1 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold text-foreground">{displayName}</p>
            <Badge variant="default">{primaryRole(me)}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">{me?.email ?? '—'}</p>
          <p className="text-xs font-medium text-muted-foreground">
            Access Level: {roleAccessLevel(me)}
          </p>
        </CardContent>
      </Card>
      <Card className="max-w-lg">
        <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" /> Credentials</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <Alert variant="danger" title="Update failed">{error}</Alert> : null}
            <Field label="Current password" required>
              <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </Field>
            <Field label="New password" required>
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </Field>
            <Field label="Confirm new password" required>
              <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </Field>
            <Button type="submit" disabled={!currentPassword || newPassword.length < 8 || mutation.isPending}>
              {mutation.isPending ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
