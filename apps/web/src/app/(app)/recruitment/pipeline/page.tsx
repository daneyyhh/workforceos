'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, FileBadge, History, LayoutGrid, Table2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import {
  ConvertCandidateDialog,
  GenerateOfferDialog,
  StageTransitionDialog,
} from '@/components/talent/talent-dialogs';
import { TalentNav } from '@/components/talent/talent-nav';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useJobOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Candidate, RecruitmentStageHistoryItem } from '@/lib/types';
import { CANDIDATE_STAGES } from '@workforceos/shared';

export default function RecruitmentPipelinePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const jobs = useJobOptions();

  const canUpdate = Boolean(hasPermission(me, 'candidates', 'UPDATE'));
  const canApproveOffers = Boolean(hasPermission(me, 'candidates', 'APPROVE'));
  const canConvert = Boolean(hasPermission(me, 'employees', 'CREATE'));

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [jobOpeningId, setJobOpeningId] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [stageModal, setStageModal] = useState<{ candidate: Candidate; initialStage?: string } | null>(null);
  const [offerTarget, setOfferTarget] = useState<Candidate | null>(null);
  const [convertTarget, setConvertTarget] = useState<Candidate | null>(null);
  const [historyTargetId, setHistoryTargetId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['talent', 'pipeline', debounced, jobOpeningId],
    queryFn: async () =>
      (
        await api.get<Candidate[]>('/talent/candidates', {
          limit: 200,
          search: debounced || undefined,
          jobOpeningId: jobOpeningId || undefined,
        })
      ).data,
  });

  const historyQuery = useQuery({
    queryKey: ['candidate', historyTargetId],
    queryFn: async () => (await api.get<Candidate>(`/talent/candidates/${historyTargetId}`)).data,
    enabled: Boolean(historyTargetId),
  });

  const quickDropMutation = useMutation({
    mutationFn: ({ id, stage, jobId }: { id: string; stage: string; jobId: string }) =>
      api.post(`/talent/candidates/${id}/stage`, { stage, jobOpeningId: jobId }),
    onSuccess: (_data, vars) => {
      toast.success(`Moved candidate to ${vars.stage}`);
      void queryClient.invalidateQueries({ queryKey: ['talent'] });
      void queryClient.invalidateQueries({ queryKey: ['candidates'] });
    },
    onError: (err) => toast.error('Stage change failed', getErrorMessage(err)),
  });

  function handleDrop(targetStage: string) {
    if (!draggingId || !canUpdate) return;
    const cand = (query.data ?? []).find((c) => c.id === draggingId);
    setDraggingId(null);
    if (!cand || cand.stage === targetStage || cand.convertedEmployee || cand.stage === 'HIRED') return;

    if (targetStage === 'REJECTED') {
      // Prompt for mandatory rejection reason
      setStageModal({ candidate: cand, initialStage: 'REJECTED' });
      return;
    }
    if (targetStage === 'HIRED') {
      if (canConvert) setConvertTarget(cand);
      else toast.error('Permission required', 'Use Hire & Convert to hire a candidate.');
      return;
    }
    quickDropMutation.mutate({ id: cand.id, stage: targetStage, jobId: cand.jobOpeningId });
  }

  const rows = query.data ?? [];

  const columns: Column<Candidate>[] = [
    {
      key: 'name',
      header: 'Candidate',
      render: (r) => (
        <div>
          <Link href={`/recruitment/candidates/${r.id}`} className="font-medium text-primary hover:underline">
            {r.firstName} {r.lastName}
          </Link>
          <p className="text-2xs text-muted-foreground">{r.email} · {r.phone}</p>
        </div>
      ),
    },
    { key: 'job', header: 'Opening', render: (r) => r.jobOpening?.title ?? '—' },
    { key: 'expectedCtc', header: 'Expected CTC', align: 'right', render: (r) => formatCurrency(r.expectedCtc, { compact: true }) },
    { key: 'stage', header: 'Stage', render: (r) => <StatusBadge status={r.stage} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => setHistoryTargetId(r.id)}>
            <History className="h-3.5 w-3.5" /> History
          </Button>
          {canUpdate && !r.convertedEmployee && r.stage !== 'HIRED' ? (
            <Button size="sm" variant="outline" onClick={() => setStageModal({ candidate: r })}>
              Move Stage
            </Button>
          ) : null}
          {canApproveOffers && !r.convertedEmployee && ['SELECTED', 'INTERVIEW', 'SHORTLISTED'].includes(r.stage) ? (
            <Button size="sm" variant="outline" onClick={() => setOfferTarget(r)}>
              <FileBadge className="h-3.5 w-3.5" /> Offer
            </Button>
          ) : null}
          {canConvert && !r.convertedEmployee && ['SELECTED', 'OFFERED'].includes(r.stage) ? (
            <Button size="sm" onClick={() => setConvertTarget(r)}>
              <UserCheck className="h-3.5 w-3.5" /> Hire
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Recruitment Pipeline"
        description="Track and move candidates across every stage from application through hiring."
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
            <Button
              size="sm"
              variant={viewMode === 'kanban' ? 'default' : 'ghost'}
              onClick={() => setViewMode('kanban')}
            >
              <LayoutGrid className="h-4 w-4" /> Kanban
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              onClick={() => setViewMode('table')}
            >
              <Table2 className="h-4 w-4" /> Table
            </Button>
          </div>
        }
      />

      <TalentNav />

      <Card className="p-4">
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search candidates in pipeline…" />
          <EntitySelect
            value={jobOpeningId}
            onValueChange={setJobOpeningId}
            options={jobs}
            placeholder="All job openings"
            allowEmpty
            noneLabel="All job openings"
            className="w-64"
          />
        </Toolbar>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : viewMode === 'table' ? (
        <Card>
          <DataTable columns={columns} rows={rows} emptyTitle="No candidates in pipeline" />
        </Card>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No candidates in pipeline"
          description="Register a candidate or clear active job filters to view pipeline columns."
        />
      ) : (
        <div className="overflow-x-auto pb-4">
          <div className="grid min-w-[1440px] grid-cols-8 gap-3">
            {CANDIDATE_STAGES.map((stage) => {
              const stageItems = rows.filter((r) => r.stage === stage);
              return (
                <div
                  key={stage}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(stage)}
                  className="flex min-h-[420px] flex-col rounded-xl border border-border bg-muted/30 p-2.5"
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2">
                    <StatusBadge status={stage} />
                    <span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-semibold tabular-nums text-muted-foreground">
                      {stageItems.length}
                    </span>
                  </div>
                  <div className="flex-1 space-y-2.5">
                    {stageItems.map((c) => {
                      const canDrag = canUpdate && !c.convertedEmployee && c.stage !== 'HIRED';
                      return (
                        <div
                          key={c.id}
                          draggable={canDrag}
                          onDragStart={() => setDraggingId(c.id)}
                          onDragEnd={() => setDraggingId(null)}
                          className="rounded-lg border border-border bg-surface p-2.5 shadow-sm transition-shadow hover:shadow-md"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <Link
                              href={`/recruitment/candidates/${c.id}`}
                              className="text-xs font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {c.firstName} {c.lastName}
                            </Link>
                            <button
                              type="button"
                              title="View stage history"
                              onClick={() => setHistoryTargetId(c.id)}
                              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <History className="h-3 w-3" />
                            </button>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {c.jobOpening?.code ?? '—'} · {c.currentCompany ?? 'Independent'}
                          </p>
                          {c.expectedCtc ? (
                            <p className="mt-1 text-[11px] font-medium text-foreground">
                              Exp: {formatCurrency(c.expectedCtc, { compact: true })}
                            </p>
                          ) : null}
                          {c.rejectionReason && c.stage === 'REJECTED' ? (
                            <p className="mt-1 line-clamp-2 text-[11px] text-danger">
                              Reason: {c.rejectionReason}
                            </p>
                          ) : null}
                          <div className="mt-2 flex flex-wrap gap-1 border-t border-border/60 pt-2">
                            {canUpdate && !c.convertedEmployee && c.stage !== 'HIRED' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px]"
                                onClick={() => setStageModal({ candidate: c })}
                              >
                                Move
                              </Button>
                            ) : null}
                            {canApproveOffers && !c.convertedEmployee && ['SELECTED', 'INTERVIEW', 'SHORTLISTED'].includes(c.stage) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[11px]"
                                onClick={() => setOfferTarget(c)}
                              >
                                Offer
                              </Button>
                            ) : null}
                            {canConvert && !c.convertedEmployee && ['SELECTED', 'OFFERED'].includes(c.stage) ? (
                              <Button
                                size="sm"
                                className="h-6 px-2 text-[11px]"
                                onClick={() => setConvertTarget(c)}
                              >
                                Hire
                              </Button>
                            ) : null}
                            {c.convertedEmployee ? (
                              <Link
                                href={`/employees/${c.convertedEmployee.id}`}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-success hover:underline"
                              >
                                <ArrowRightLeft className="h-3 w-3" /> {c.convertedEmployee.employeeCode}
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <StageTransitionDialog
        candidate={stageModal?.candidate ?? null}
        initialStage={stageModal?.initialStage}
        onClose={() => setStageModal(null)}
      />
      <GenerateOfferDialog
        open={Boolean(offerTarget)}
        candidate={offerTarget}
        onClose={() => setOfferTarget(null)}
      />
      <ConvertCandidateDialog
        candidate={convertTarget}
        onClose={() => setConvertTarget(null)}
      />

      <Dialog open={Boolean(historyTargetId)} onOpenChange={(o) => !o && setHistoryTargetId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Stage History — {historyQuery.data?.firstName} {historyQuery.data?.lastName}
            </DialogTitle>
          </DialogHeader>
          {historyQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (historyQuery.data?.stageHistory ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No stage transitions recorded.</p>
          ) : (
            <div className="space-y-2.5">
              {(historyQuery.data?.stageHistory ?? []).map((item: RecruitmentStageHistoryItem) => (
                <div key={item.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {item.fromStage ? (
                        <>
                          <StatusBadge status={item.fromStage} />
                          <span className="text-muted-foreground">→</span>
                        </>
                      ) : null}
                      <StatusBadge status={item.toStage} />
                    </div>
                    <span className="text-2xs text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                  </div>
                  {item.rejectionReason ? (
                    <p className="mt-1 text-danger">Rejection reason: {item.rejectionReason}</p>
                  ) : null}
                  {item.notes ? <p className="mt-1 text-foreground">{item.notes}</p> : null}
                  <p className="mt-1 text-2xs text-muted-foreground">
                    Changed by: {item.changedBy?.email ?? 'System'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
