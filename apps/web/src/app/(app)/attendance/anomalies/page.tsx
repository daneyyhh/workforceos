'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ANOMALY_STATUSES, ANOMALY_TYPES } from '@workforceos/shared';
import { ScanSearch, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { Field, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import type { AttendanceAnomaly } from '@/lib/types';

export default function AttendanceAnomaliesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const canReview = Boolean(hasPermission(me, 'workforce', 'APPROVE') || hasPermission(me, 'attendance', 'APPROVE'));

  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [reviewTarget, setReviewTarget] = useState<AttendanceAnomaly | null>(null);
  const [decisionStatus, setDecisionStatus] = useState('RESOLVED');
  const [reviewNotes, setReviewNotes] = useState('');

  const query = useQuery({
    queryKey: ['attendance', 'anomalies', statusFilter, typeFilter],
    queryFn: async () =>
      (
        await api.get<AttendanceAnomaly[]>('/attendance/anomalies', {
          status: statusFilter || undefined,
          anomalyType: typeFilter || undefined,
          limit: 50,
        })
      ).data,
  });

  const scanMutation = useMutation({
    mutationFn: () => api.post('/attendance/anomalies/scan'),
    onSuccess: (res: any) => {
      toast.success(
        'Anomaly scan finished',
        `Scanned ${res?.data?.scannedRecords ?? 0} logs, flagged ${res?.data?.anomaliesCreated ?? 0} new anomalies.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'anomalies'] });
    },
    onError: (err) => toast.error('Scan failed', getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.post(`/attendance/anomalies/${reviewTarget!.id}/review`, {
        decisionStatus,
        notes: reviewNotes,
      }),
    onSuccess: () => {
      toast.success('Anomaly review recorded');
      setReviewTarget(null);
      setReviewNotes('');
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'anomalies'] });
    },
    onError: (err) => toast.error('Review failed', getErrorMessage(err)),
  });

  const columns: Column<AttendanceAnomaly>[] = [
    { key: 'anomalyDate', header: 'Date', render: (r) => formatDate(r.anomalyDate) },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) =>
        r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : '—',
    },
    { key: 'anomalyType', header: 'Rule / Type', render: (r) => <Badge variant="outline">{r.anomalyType.replaceAll('_', ' ')}</Badge> },
    { key: 'severity', header: 'Severity', render: (r) => <StatusBadge status={r.severity} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'summary', header: 'Detection Details', render: (r) => <span className="text-xs">{r.summary}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        canReview ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setReviewTarget(r);
              setDecisionStatus('RESOLVED');
              setReviewNotes('');
            }}
          >
            Review
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Workforce Assurance"
        title="Attendance Anomaly Detection"
        description="Automated detection flags missing check-outs, out-of-geofence punches, repeated lates, and excessive hours for human review."
        actions={
          canReview ? (
            <Button size="sm" variant="outline" disabled={scanMutation.isPending} onClick={() => scanMutation.mutate()}>
              <ScanSearch className="h-4 w-4" /> {scanMutation.isPending ? 'Scanning…' : 'Scan missing check-outs'}
            </Button>
          ) : null
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
        Anomalies require explicit HR or Manager review and never automatically deduct pay or penalize employees.
      </div>

      <Card>
        <Toolbar>
          <EntitySelect
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={ANOMALY_STATUSES.map((s) => ({ value: s, label: s.replaceAll('_', ' ') }))}
            placeholder="All statuses"
            allowEmpty
            className="w-44"
          />
          <EntitySelect
            value={typeFilter}
            onValueChange={setTypeFilter}
            options={ANOMALY_TYPES.map((t) => ({ value: t, label: t.replaceAll('_', ' ') }))}
            placeholder="All rule types"
            allowEmpty
            className="w-56"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          emptyTitle="No attendance anomalies match your filters"
        />
      </Card>

      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Review Attendance Anomaly</DialogTitle></DialogHeader>
          <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
            <p className="font-medium">
              {reviewTarget?.employee?.firstName} {reviewTarget?.employee?.lastName} · {reviewTarget?.anomalyType.replaceAll('_', ' ')}
            </p>
            <p className="mt-1 text-muted-foreground">{reviewTarget?.summary}</p>
          </div>
          <Field label="Decision Status" required>
            <EntitySelect
              value={decisionStatus}
              onValueChange={setDecisionStatus}
              options={['UNDER_REVIEW', 'RESOLVED', 'DISMISSED', 'ESCALATED'].map((s) => ({
                value: s,
                label: s.replaceAll('_', ' '),
              }))}
            />
          </Field>
          <Field label="Mandatory Review Notes" required>
            <Textarea
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Document verification findings (e.g. approved client-site visit or confirmed network outage)"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewTarget(null)}>Cancel</Button>
            <Button disabled={reviewNotes.trim().length < 3 || reviewMutation.isPending} onClick={() => reviewMutation.mutate()}>
              Record decision
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
