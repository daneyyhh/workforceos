'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  Download,
  Eye,
  FileBadge,
  Plus,
  Upload,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import {
  ConvertCandidateDialog,
  GenerateOfferDialog,
  StageTransitionDialog,
} from '@/components/talent/talent-dialogs';
import { downloadCandidateResume } from '@/components/talent/talent-helpers';
import { TalentNav } from '@/components/talent/talent-nav';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { SearchInput, Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob, formatCurrency } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { useJobOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Candidate } from '@/lib/types';
import { CANDIDATE_STAGES, type PaginationMeta } from '@workforceos/shared';

export default function CandidatesPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const jobs = useJobOptions();

  const canCreate = Boolean(hasPermission(me, 'candidates', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'candidates', 'UPDATE'));
  const canApproveOffers = Boolean(hasPermission(me, 'candidates', 'APPROVE'));
  const canExport = Boolean(hasPermission(me, 'candidates', 'EXPORT'));
  const canConvert = Boolean(hasPermission(me, 'employees', 'CREATE'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [stageFilter, setStageFilter] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [jobOpeningId, setJobOpeningId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [totalExperienceYrs, setTotalExperienceYrs] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [currentCtc, setCurrentCtc] = useState('');
  const [expectedCtc, setExpectedCtc] = useState('');
  const [noticePeriodDays, setNoticePeriodDays] = useState('');
  const [source, setSource] = useState('LinkedIn');
  const [notes, setNotes] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [quickUploadCandidateId, setQuickUploadCandidateId] = useState<string | null>(null);

  const [stageTarget, setStageTarget] = useState<Candidate | null>(null);
  const [offerTarget, setOfferTarget] = useState<Candidate | null>(null);
  const [convertTarget, setConvertTarget] = useState<Candidate | null>(null);

  const query = useQuery({
    queryKey: ['candidates', page, debounced, stageFilter, jobFilter, showArchived, sortBy, sortOrder],
    queryFn: async () => {
      const res = await api.get<Candidate[]>('/talent/candidates', {
        page,
        limit: 20,
        search: debounced || undefined,
        stage: stageFilter || undefined,
        jobOpeningId: jobFilter || undefined,
        archived: showArchived ? 'true' : undefined,
        sortBy,
        sortOrder,
      });
      return { rows: res.data, meta: res.meta as PaginationMeta };
    },
  });

  function resetCreateForm() {
    setJobOpeningId('');
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setLocation('');
    setCurrentCompany('');
    setTotalExperienceYrs('');
    setQualifications('');
    setSkillsText('');
    setCurrentCtc('');
    setExpectedCtc('');
    setNoticePeriodDays('');
    setSource('LinkedIn');
    setNotes('');
    setResumeFile(null);
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      const created = await api.post<Candidate>('/talent/candidates', {
        jobOpeningId,
        firstName,
        lastName,
        email,
        phone,
        location: location || undefined,
        currentCompany: currentCompany || undefined,
        totalExperienceYrs: totalExperienceYrs || undefined,
        qualifications: qualifications || undefined,
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        currentCtc: currentCtc || undefined,
        expectedCtc: expectedCtc || undefined,
        noticePeriodDays: noticePeriodDays ? Number(noticePeriodDays) : undefined,
        source: source || undefined,
        notes: notes || undefined,
      });

      if (resumeFile) {
        const fd = new FormData();
        fd.append('file', resumeFile);
        await api.upload(`/talent/candidates/${created.id}/resume`, fd);
      }
      return created;
    },
    onSuccess: () => {
      toast.success('Candidate added');
      setCreateOpen(false);
      resetCreateForm();
      void queryClient.invalidateQueries({ queryKey: ['candidates'] });
      void queryClient.invalidateQueries({ queryKey: ['talent'] });
      void queryClient.invalidateQueries({ queryKey: ['options', 'candidates'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const resumeUploadMutation = useMutation({
    mutationFn: async ({ candidateId, file }: { candidateId: string; file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.upload(`/talent/candidates/${candidateId}/resume`, fd);
    },
    onSuccess: () => {
      toast.success('Resume uploaded securely');
      setQuickUploadCandidateId(null);
      void queryClient.invalidateQueries({ queryKey: ['candidates'] });
      void queryClient.invalidateQueries({ queryKey: ['talent'] });
    },
    onError: (err) => toast.error('Resume upload failed', getErrorMessage(err)),
  });

  async function handleExportCsv() {
    try {
      const blob = await api.blob('/talent/candidates/export/csv', {
        search: debounced || undefined,
        stage: stageFilter || undefined,
        jobOpeningId: jobFilter || undefined,
      });
      downloadBlob(blob, 'workforceos-candidates.csv');
      toast.success('Candidates CSV exported');
    } catch (err) {
      toast.error('Export failed', getErrorMessage(err));
    }
  }

  const columns: Column<Candidate>[] = [
    {
      key: 'name',
      header: 'Candidate',
      render: (r) => (
        <div className="space-y-0.5">
          <Link href={`/recruitment/candidates/${r.id}`} className="font-medium text-primary hover:underline">
            {r.firstName} {r.lastName}
          </Link>
          <p className="text-2xs text-muted-foreground">{r.email} · {r.phone}</p>
          {(r.skills ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {(r.skills ?? []).slice(0, 3).map((s) => (
                <Badge key={s} variant="outline" className="text-[10px]">
                  {s}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      ),
    },
    { key: 'job', header: 'Opening', render: (r) => r.jobOpening?.title ?? '—' },
    {
      key: 'currentCompany',
      header: 'Current Org & Exp',
      render: (r) => (
        <div>
          <p>{r.currentCompany ?? '—'}</p>
          {r.totalExperienceYrs ? <p className="text-2xs text-muted-foreground">{r.totalExperienceYrs} yrs</p> : null}
        </div>
      ),
    },
    {
      key: 'expectedCtc',
      header: 'Expected CTC',
      align: 'right',
      render: (r) => formatCurrency(r.expectedCtc, { compact: true }),
    },
    {
      key: 'resume',
      header: 'Resume',
      render: (r) =>
        r.hasResume || r.resumeFileName ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-primary"
            onClick={() => void downloadCandidateResume(r.id, toast)}
          >
            <Download className="h-3.5 w-3.5" /> {r.resumeFileName ? 'Download' : 'Resume'}
          </Button>
        ) : canUpdate ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => {
              setQuickUploadCandidateId(r.id);
              quickUploadInputRef.current?.click();
            }}
          >
            <Upload className="h-3.5 w-3.5" /> Upload
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    { key: 'stage', header: 'Pipeline stage', render: (r) => <StatusBadge status={r.stage} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Button asChild size="icon-sm" variant="ghost" aria-label={`View ${r.firstName} ${r.lastName}`}>
            <Link href={`/recruitment/candidates/${r.id}`}>
              <Eye className="h-3.5 w-3.5" />
            </Link>
          </Button>
          {canUpdate && !r.convertedEmployee && r.stage !== 'HIRED' ? (
            <Button size="sm" variant="outline" onClick={() => setStageTarget(r)}>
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
          {r.convertedEmployee ? (
            <Link
              href={`/employees/${r.convertedEmployee.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-success hover:underline"
            >
              <ArrowRightLeft className="h-3 w-3" /> {r.convertedEmployee.employeeCode}
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Candidates"
        description="Search applicants, manage resumes, progress pipeline stages, issue offers, and convert hires into employees."
        actions={
          <>
            {canExport ? (
              <Button variant="outline" size="sm" onClick={() => void handleExportCsv()}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            ) : null}
            {canCreate ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Add candidate
              </Button>
            ) : null}
          </>
        }
      />

      <TalentNav />

      <input
        ref={quickUploadInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && quickUploadCandidateId) {
            resumeUploadMutation.mutate({ candidateId: quickUploadCandidateId, file: f });
          }
          e.target.value = '';
        }}
      />

      <Card>
        <Toolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, email, phone, company…"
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
          <EntitySelect
            value={stageFilter}
            onValueChange={(v) => {
              setStageFilter(v);
              setPage(1);
            }}
            options={CANDIDATE_STAGES.map((s) => ({ value: s, label: s }))}
            placeholder="All stages"
            allowEmpty
            noneLabel="All stages"
            className="w-40"
          />
          <EntitySelect
            value={`${sortBy}:${sortOrder}`}
            onValueChange={(v) => {
              const [col, dir] = v.split(':');
              setSortBy(col);
              setSortOrder((dir as 'asc' | 'desc') || 'desc');
            }}
            options={[
              { value: 'createdAt:desc', label: 'Newest first' },
              { value: 'firstName:asc', label: 'Name A–Z' },
              { value: 'expectedCtc:desc', label: 'Highest expected CTC' },
              { value: 'totalExperienceYrs:desc', label: 'Most experienced' },
            ]}
            className="w-44"
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setPage(1);
              }}
            />
            Show archived
          </label>
        </Toolbar>
        <DataTable
          columns={columns}
          rows={query.data?.rows ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          meta={query.data?.meta}
          onPageChange={setPage}
          emptyTitle="No candidates found"
        />
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Register Candidate</DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            <Field label="Job opening" required className="sm:col-span-2">
              <EntitySelect
                value={jobOpeningId}
                onValueChange={setJobOpeningId}
                options={jobs}
                placeholder="Select job opening"
              />
            </Field>
            <Field label="First name" required>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </Field>
            <Field label="Last name" required>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </Field>
            <Field label="Email" required>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Phone" required>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98450 12345" />
            </Field>
            <Field label="Location">
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Bengaluru" />
            </Field>
            <Field label="Source">
              <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="LinkedIn / Referral" />
            </Field>
            <Field label="Current company">
              <Input value={currentCompany} onChange={(e) => setCurrentCompany(e.target.value)} />
            </Field>
            <Field label="Total experience (yrs)">
              <Input
                type="number"
                step="0.5"
                min={0}
                value={totalExperienceYrs}
                onChange={(e) => setTotalExperienceYrs(e.target.value)}
              />
            </Field>
            <Field label="Current CTC (INR)">
              <Input type="number" value={currentCtc} onChange={(e) => setCurrentCtc(e.target.value)} />
            </Field>
            <Field label="Expected CTC (INR)">
              <Input type="number" value={expectedCtc} onChange={(e) => setExpectedCtc(e.target.value)} />
            </Field>
            <Field label="Notice period (days)">
              <Input type="number" min={0} value={noticePeriodDays} onChange={(e) => setNoticePeriodDays(e.target.value)} />
            </Field>
            <Field label="Qualifications">
              <Input value={qualifications} onChange={(e) => setQualifications(e.target.value)} placeholder="B.Tech CSE" />
            </Field>
            <Field label="Skills (comma-separated)" className="sm:col-span-2">
              <Input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="TypeScript, React, NestJS, PostgreSQL"
              />
            </Field>
            <Field label="Resume (PDF or DOCX, max 10 MB)" className="sm:col-span-2">
              <Input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
              />
            </Field>
            <Field label="Initial notes" className="sm:col-span-2">
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              disabled={!jobOpeningId || !firstName || !lastName || !email || !phone || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Saving…' : 'Save candidate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <StageTransitionDialog candidate={stageTarget} onClose={() => setStageTarget(null)} />
      <GenerateOfferDialog open={Boolean(offerTarget)} candidate={offerTarget} onClose={() => setOfferTarget(null)} />
      <ConvertCandidateDialog candidate={convertTarget} onClose={() => setConvertTarget(null)} />
    </div>
  );
}
