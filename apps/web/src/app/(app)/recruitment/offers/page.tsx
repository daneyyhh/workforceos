'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Send, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { ConvertCandidateDialog, GenerateOfferDialog } from '@/components/talent/talent-dialogs';
import { downloadOfferLetterPdf } from '@/components/talent/talent-helpers';
import { TalentNav } from '@/components/talent/talent-nav';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useJobOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Candidate, JobOffer } from '@/lib/types';
import { OFFER_STATUSES, type PaginationMeta } from '@workforceos/shared';

export default function OffersPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const jobs = useJobOptions();

  const canApproveOffers = Boolean(hasPermission(me, 'candidates', 'APPROVE'));
  const canConvert = Boolean(hasPermission(me, 'employees', 'CREATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [reasonModal, setReasonModal] = useState<{ offer: JobOffer; targetStatus: 'DECLINED' | 'WITHDRAWN' } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [convertTarget, setConvertTarget] = useState<Candidate | null>(null);

  const query = useQuery({
    queryKey: ['offers', page, debounced, statusFilter, jobFilter],
    queryFn: async () => {
      const res = await api.get<JobOffer[]>('/talent/offers', {
        page,
        limit: 20,
        search: debounced || undefined,
        status: statusFilter || undefined,
        jobOpeningId: jobFilter || undefined,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['offers'] });
    void queryClient.invalidateQueries({ queryKey: ['candidates'] });
    void queryClient.invalidateQueries({ queryKey: ['candidate'] });
    void queryClient.invalidateQueries({ queryKey: ['talent'] });
  }

  const statusMutation = useMutation({
    mutationFn: ({ offerId, status, reason }: { offerId: string; status: string; reason?: string }) =>
      api.patch(`/talent/offers/${offerId}`, {
        status,
        declinedReason: status === 'DECLINED' ? reason : undefined,
        withdrawalReason: status === 'WITHDRAWN' ? reason : undefined,
      }),
    onSuccess: () => {
      toast.success('Offer status updated');
      setReasonModal(null);
      setReasonText('');
      invalidateAll();
    },
    onError: (err) => toast.error('Offer update failed', getErrorMessage(err)),
  });

  const columns: Column<JobOffer>[] = [
    {
      key: 'offerNumber',
      header: 'Offer Ref',
      render: (r) => <span className="font-mono text-xs">{r.offerNumber || r.id.slice(0, 8).toUpperCase()}</span>,
    },
    {
      key: 'candidate',
      header: 'Candidate',
      render: (r) =>
        r.candidate ? (
          <div>
            <Link href={`/recruitment/candidates/${r.candidate.id}`} className="font-medium text-primary hover:underline">
              {r.candidate.firstName} {r.candidate.lastName}
            </Link>
            <p className="text-2xs text-muted-foreground">{r.candidate.email}</p>
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'position',
      header: 'Offered Position',
      render: (r) => (
        <div>
          <p className="font-medium">{r.offeredPosition || r.jobOpening?.title || '—'}</p>
          <p className="text-2xs text-muted-foreground">
            {r.department?.name || r.jobOpening?.department?.name || '—'} · {r.jobOpening?.code ?? ''}
          </p>
        </div>
      ),
    },
    {
      key: 'offeredAnnualCtc',
      header: 'Annual CTC',
      align: 'right',
      render: (r) => formatCurrency(r.offeredAnnualCtc),
    },
    {
      key: 'proposedJoiningDate',
      header: 'Joining / Expiry',
      render: (r) => (
        <div>
          <p>{formatDate(r.proposedJoiningDate)}</p>
          {r.expiresAt ? <p className="text-2xs text-muted-foreground">Exp: {formatDate(r.expiresAt)}</p> : null}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void downloadOfferLetterPdf(r.id, r.offerNumber, toast)}
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </Button>
          {canApproveOffers && r.status === 'DRAFT' ? (
            <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ offerId: r.id, status: 'SENT' })}>
              <Send className="h-3.5 w-3.5" /> Send
            </Button>
          ) : null}
          {canApproveOffers && r.status === 'SENT' ? (
            <>
              <Button size="sm" onClick={() => statusMutation.mutate({ offerId: r.id, status: 'ACCEPTED' })}>
                Accept
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setReasonModal({ offer: r, targetStatus: 'DECLINED' });
                  setReasonText('');
                }}
              >
                Decline
              </Button>
            </>
          ) : null}
          {canApproveOffers && (r.status === 'DRAFT' || r.status === 'SENT') ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-muted"
              onClick={() => {
                setReasonModal({ offer: r, targetStatus: 'WITHDRAWN' });
                setReasonText('');
              }}
            >
              Withdraw
            </Button>
          ) : null}
          {canConvert && r.status === 'ACCEPTED' && r.candidate && !r.candidate.convertedEmployee ? (
            <Button
              size="sm"
              onClick={() =>
                setConvertTarget({
                  ...(r.candidate as Candidate),
                  jobOpeningId: r.jobOpeningId,
                  jobOpening: r.jobOpening,
                  offers: [r],
                })
              }
            >
              <UserCheck className="h-3.5 w-3.5" /> Convert Hire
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
        title="Offer Management"
        description="Issue formal employment offers in INR, manage acceptances or withdrawals, generate offer PDFs, and convert hires."
        actions={
          canApproveOffers ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Generate offer
            </Button>
          ) : null
        }
      />

      <TalentNav />

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search offer ref, candidate, position…"
          />
          <EntitySelect
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={OFFER_STATUSES.map((s) => ({ value: s, label: s }))}
            placeholder="All offer statuses"
            allowEmpty
            noneLabel="All statuses"
            className="w-40"
          />
          <EntitySelect
            value={jobFilter}
            onValueChange={(v) => {
              setJobFilter(v);
              setPage(1);
            }}
            options={jobs}
            placeholder="All job openings"
            allowEmpty
            noneLabel="All job openings"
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
          emptyTitle="No job offers issued yet"
        />
      </Card>

      <GenerateOfferDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <ConvertCandidateDialog candidate={convertTarget} onClose={() => setConvertTarget(null)} />

      <Dialog open={Boolean(reasonModal)} onOpenChange={(o) => !o && setReasonModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reasonModal?.targetStatus === 'WITHDRAWN' ? 'Withdraw Job Offer' : 'Mark Offer Declined'}
            </DialogTitle>
          </DialogHeader>
          <Field label="Reason" required>
            <Input
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={
                reasonModal?.targetStatus === 'WITHDRAWN'
                  ? 'Position placed on hold / budget revision'
                  : 'Candidate accepted another offer / compensation mismatch'
              }
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonModal(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!reasonText.trim() || statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({
                  offerId: reasonModal!.offer.id,
                  status: reasonModal!.targetStatus,
                  reason: reasonText,
                })
              }
            >
              {statusMutation.isPending ? 'Updating…' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
