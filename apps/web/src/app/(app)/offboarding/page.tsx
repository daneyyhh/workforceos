'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, CheckCircle2, Download, PackageCheck, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, Input } from '@/components/ui/input';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob, formatCurrency, formatDate, todayIso } from '@/lib/format';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface OffboardingRow {
  id: string;
  employeeId: string;
  resignationDate: string;
  requestedLastDay: string;
  approvedLastDay?: string | null;
  reason: string;
  status: string;
  resignationApproved: boolean;
  assetClearanceDone: boolean;
  fnfPayableAmount?: string | null;
  fnfNotes?: string | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department?: { name: string };
    designation?: { title: string };
  };
}

export default function OffboardingPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();

  const canApprove = Boolean(hasPermission(me, 'offboarding', 'APPROVE'));
  const canProcess = Boolean(hasPermission(me, 'offboarding', 'PROCESS'));
  const isAllScope = hasPermission(me, 'offboarding', 'CREATE') === 'ALL';

  const [resignOpen, setResignOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [requestedLastDay, setRequestedLastDay] = useState(todayIso());
  const [reason, setReason] = useState('');

  const [exitTarget, setExitTarget] = useState<OffboardingRow | null>(null);
  const [exitNotes, setExitNotes] = useState('');
  const [exitRating, setExitRating] = useState('4');

  const query = useQuery({
    queryKey: ['offboarding'],
    queryFn: async () => (await api.get<OffboardingRow[]>('/offboarding')).data,
  });

  const resignMutation = useMutation({
    mutationFn: () =>
      api.post('/offboarding/resign', {
        employeeId: isAllScope && employeeId ? employeeId : undefined,
        requestedLastDay,
        reason,
      }),
    onSuccess: () => {
      toast.success('Resignation submitted');
      setResignOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['offboarding'] });
    },
    onError: (err) => toast.error('Submission failed', getErrorMessage(err)),
  });

  const stepMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => api.post(path, body ?? {}),
    onSuccess: () => {
      toast.success('Offboarding updated');
      setExitTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['offboarding'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  async function downloadLetter(proc: OffboardingRow, type: 'experience' | 'relieving') {
    try {
      const blob = await api.blob(`/offboarding/${proc.id}/letters/${type}`);
      downloadBlob(blob, `${proc.employee.employeeCode}-${type}-letter.pdf`);
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Employee Lifecycle"
        title="Offboarding & Full and Final"
        description="Manage resignations, notice periods, exit interviews, asset clearance, FnF settlement, and relieving letters."
        actions={
          <Button size="sm" onClick={() => setResignOpen(true)}>
            <Plus className="h-4 w-4" /> Submit resignation
          </Button>
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState title="No active offboarding cases" />
      ) : (
        <div className="space-y-4">
          {(query.data ?? []).map((proc) => (
            <Card key={proc.id}>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {proc.employee.firstName} {proc.employee.lastName} ({proc.employee.employeeCode})
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Resigned {formatDate(proc.resignationDate)} · Last working day: {formatDate(proc.approvedLastDay ?? proc.requestedLastDay)} · Reason: {proc.reason}
                  </p>
                </div>
                <StatusBadge status={proc.status} />
              </CardHeader>
              <CardContent className="space-y-3">
                {proc.fnfPayableAmount ? (
                  <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                    <span className="font-semibold">FnF Settlement:</span> {formatCurrency(proc.fnfPayableAmount)} — {proc.fnfNotes}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {canApprove && !proc.resignationApproved ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        stepMutation.mutate({
                          path: `/offboarding/${proc.id}/approve`,
                          body: { approvedLastDay: proc.requestedLastDay.slice(0, 10) },
                        })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Approve resignation
                    </Button>
                  ) : null}
                  {canProcess ? (
                    <Button size="sm" variant="outline" onClick={() => setExitTarget(proc)}>
                      Exit interview
                    </Button>
                  ) : null}
                  {canProcess && !proc.assetClearanceDone ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => stepMutation.mutate({ path: `/offboarding/${proc.id}/asset-clearance` })}
                    >
                      <PackageCheck className="h-3.5 w-3.5" /> Verify asset clearance
                    </Button>
                  ) : null}
                  {canProcess ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => stepMutation.mutate({ path: `/offboarding/${proc.id}/fnf` })}
                    >
                      <Calculator className="h-3.5 w-3.5" /> Calculate FnF
                    </Button>
                  ) : null}
                  {canApprove && proc.status !== 'COMPLETED' && proc.assetClearanceDone ? (
                    <Button size="sm" onClick={() => stepMutation.mutate({ path: `/offboarding/${proc.id}/complete` })}>
                      <ShieldCheck className="h-3.5 w-3.5" /> Complete & Deactivate
                    </Button>
                  ) : null}
                  <Button size="sm" variant="ghost" onClick={() => void downloadLetter(proc, 'experience')}>
                    <Download className="h-3.5 w-3.5" /> Experience Letter
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void downloadLetter(proc, 'relieving')}>
                    <Download className="h-3.5 w-3.5" /> Relieving Letter
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={resignOpen} onOpenChange={setResignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit resignation</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {isAllScope ? (
              <Field label="Employee (leave blank for self)">
                <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Current employee" allowEmpty />
              </Field>
            ) : null}
            <Field label="Requested last working day" required>
              <Input type="date" value={requestedLastDay} onChange={(e) => setRequestedLastDay(e.target.value)} />
            </Field>
            <Field label="Reason" required>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Personal growth / Relocation" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResignOpen(false)}>Cancel</Button>
            <Button disabled={!reason.trim() || resignMutation.isPending} onClick={() => resignMutation.mutate()}>
              {resignMutation.isPending ? 'Submitting…' : 'Submit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(exitTarget)} onOpenChange={(o) => !o && setExitTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record exit interview</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="Overall experience rating (1–5)">
              <EntitySelect
                value={exitRating}
                onValueChange={setExitRating}
                options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} / 5` }))}
              />
            </Field>
            <Field label="Exit interview notes" required>
              <textarea
                rows={4}
                value={exitNotes}
                onChange={(e) => setExitNotes(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExitTarget(null)}>Cancel</Button>
            <Button
              disabled={!exitNotes.trim() || stepMutation.isPending}
              onClick={() =>
                stepMutation.mutate({
                  path: `/offboarding/${exitTarget!.id}/exit-interview`,
                  body: { notes: exitNotes, rating: Number(exitRating) },
                })
              }
            >
              Save feedback
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
