'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader, ErrorState } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

interface StatutoryRule {
  id: string;
  code: string;
  name: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  ruleConfig: Record<string, unknown>;
  isActive: boolean;
}

export default function StatutoryRulesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = Boolean(hasPermission(me, 'payroll', 'UPDATE'));

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [configJson, setConfigJson] = useState('{\n  "employeeRatePct": "12.00",\n  "employerRatePct": "12.00",\n  "wageCeiling": "15000.00",\n  "capAtCeiling": true\n}');

  const query = useQuery({
    queryKey: ['payroll', 'statutory-rules'],
    queryFn: async () => (await api.get<StatutoryRule[]>('/payroll/statutory-rules')).data,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const ruleConfig = JSON.parse(configJson) as Record<string, unknown>;
      return api.post('/payroll/statutory-rules', { code, name, effectiveFrom, ruleConfig });
    },
    onSuccess: () => {
      toast.success('Statutory rule saved');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['payroll', 'statutory-rules'] });
    },
    onError: (err) => toast.error('Invalid configuration', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Payroll & Compliance"
        title="Indian Statutory Rules"
        description="Effective-dated EPF, ESI, Professional Tax, and Income Tax TDS rules. Zero hardcoded percentages."
        actions={
          canUpdate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Add / Update rule
            </Button>
          ) : null
        }
      />

      <Alert variant="info" title="Compliance verification notice">
        All statutory percentages and slabs are configurable and effective-dated. Validate tax and statutory slabs against applicable Indian regulations before production payroll runs.
      </Alert>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(query.data ?? []).map((rule) => (
            <Card key={rule.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <CardTitle className="break-words">{rule.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Code: {rule.code} · Effective from {formatDate(rule.effectiveFrom)}
                  </p>
                </div>
                <Badge variant={rule.isActive ? 'success' : 'secondary'}>
                  {rule.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-lg bg-muted/60 p-3 text-xs text-foreground">
                  {JSON.stringify(rule.ruleConfig, null, 2)}
                </pre>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Upsert effective-dated statutory rule</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Rule code" required>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EPF" />
            </Field>
            <Field label="Effective from" required>
              <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            </Field>
            <Field label="Rule name" required className="sm:col-span-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Employees Provident Fund" />
            </Field>
          </FormGrid>
          <Field label="Rule JSON configuration" required className="mt-2">
            <textarea
              rows={7}
              value={configJson}
              onChange={(e) => setConfigJson(e.target.value)}
              className="w-full rounded-lg border border-input bg-surface p-2.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!code.trim() || !name.trim() || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Saving…' : 'Save rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
