'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { Policy } from '@/lib/types';

export default function PoliciesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'documents', 'CREATE'));

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('1.0');
  const [summary, setSummary] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(todayIso());

  const query = useQuery({
    queryKey: ['documents', 'policies', 'my'],
    queryFn: async () => (await api.get<Policy[]>('/documents/policies/my')).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/documents/policies', {
        code,
        title,
        version,
        summary: summary || undefined,
        contentMarkdown: contentMarkdown || undefined,
        effectiveDate,
      }),
    onSuccess: () => {
      toast.success('Policy published');
      setOpen(false);
      setCode('');
      setTitle('');
      void queryClient.invalidateQueries({ queryKey: ['documents', 'policies'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const ackMutation = useMutation({
    mutationFn: (id: string) => api.post(`/documents/policies/${id}/acknowledge`, {}),
    onSuccess: () => {
      toast.success('Policy acknowledged');
      void queryClient.invalidateQueries({ queryKey: ['documents', 'policies'] });
    },
    onError: (err) => toast.error('Acknowledgement failed', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Compliance"
        title="Company Policies"
        description="Official HR, Information Security, and statutory workplace policies with employee acknowledgements."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> New policy
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState title="No company policies published" />
      ) : (
        <div className="space-y-4">
          {(query.data ?? []).map((p) => (
            <Card key={p.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>{p.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {p.code} · Version {p.version} · Effective {formatDate(p.effectiveDate)}
                  </p>
                </div>
                {p.acknowledged ? (
                  <Badge variant="success">Acknowledged {formatDate(p.acknowledgedAt)}</Badge>
                ) : me?.employee ? (
                  <Button size="sm" onClick={() => ackMutation.mutate(p.id)} disabled={ackMutation.isPending}>
                    <CheckCircle2 className="h-4 w-4" /> Acknowledge policy
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                {p.summary ? <p className="font-medium text-foreground">{p.summary}</p> : null}
                {p.contentMarkdown ? <p className="whitespace-pre-wrap">{p.contentMarkdown}</p> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Publish company policy</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Policy code" required><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="POL-SEC-2026" /></Field>
            <Field label="Version" required><Input value={version} onChange={(e) => setVersion(e.target.value)} /></Field>
            <Field label="Title" required className="sm:col-span-2"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Effective date" required><Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} /></Field>
          </FormGrid>
          <Field label="Summary" className="mt-2"><Input value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
          <Field label="Policy text" className="mt-2">
            <textarea
              rows={5}
              value={contentMarkdown}
              onChange={(e) => setContentMarkdown(e.target.value)}
              className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!code || !title || createMutation.isPending} onClick={() => createMutation.mutate()}>
              Publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
