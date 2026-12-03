'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Download,
  FileBadge,
  Pencil,
  Plus,
  Upload,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import {
  ConvertCandidateDialog,
  GenerateOfferDialog,
  StageTransitionDialog,
} from '@/components/talent/talent-dialogs';
import { downloadCandidateResume, downloadOfferLetterPdf } from '@/components/talent/talent-helpers';
import { TalentNav } from '@/components/talent/talent-nav';
import { DetailRow } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime, relativeTime } from '@/lib/format';
import { useJobOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Candidate } from '@/lib/types';

export default function CandidateProfilePage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id ?? '');
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const jobs = useJobOptions();

  const canUpdate = Boolean(hasPermission(me, 'candidates', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'candidates', 'DELETE'));
  const canApproveOffers = Boolean(hasPermission(me, 'candidates', 'APPROVE'));
  const canConvert = Boolean(hasPermission(me, 'employees', 'CREATE'));

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignJobId, setAssignJobId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const query = useQuery({
    queryKey: ['candidate', id],
    queryFn: async () => (await api.get<Candidate>(`/talent/candidates/${id}`)).data,
    enabled: Boolean(id),
  });

  function openEditModal(cand: Candidate) {
    setEditForm({
      firstName: cand.firstName,
      lastName: cand.lastName,
      email: cand.email,
      phone: cand.phone,
      location: cand.location ?? '',
      currentCompany: cand.currentCompany ?? '',
      totalExperienceYrs: cand.totalExperienceYrs ? String(cand.totalExperienceYrs) : '',
      qualifications: cand.qualifications ?? '',
      skillsText: (cand.skills ?? []).join(', '),
      currentCtc: cand.currentCtc ? String(Math.round(Number(cand.currentCtc))) : '',
      expectedCtc: cand.expectedCtc ? String(Math.round(Number(cand.expectedCtc))) : '',
      noticePeriodDays: cand.noticePeriodDays !== null && cand.noticePeriodDays !== undefined ? String(cand.noticePeriodDays) : '',
      linkedinUrl: cand.linkedinUrl ?? '',
      source: cand.source ?? '',
      notes: cand.notes ?? '',
    });
    setEditOpen(true);
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['candidate', id] });
    void queryClient.invalidateQueries({ queryKey: ['candidates'] });
    void queryClient.invalidateQueries({ queryKey: ['talent'] });
  }

  const editMutation = useMutation({
    mutationFn: () =>
      api.patch(`/talent/candidates/${id}`, {
        firstName: editForm.firstName,
        lastName: editForm.lastName,
        email: editForm.email,
        phone: editForm.phone,
        location: editForm.location || null,
        currentCompany: editForm.currentCompany || null,
        totalExperienceYrs: editForm.totalExperienceYrs || null,
        qualifications: editForm.qualifications || null,
        skills: (editForm.skillsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        currentCtc: editForm.currentCtc || null,
        expectedCtc: editForm.expectedCtc || null,
        noticePeriodDays: editForm.noticePeriodDays ? Number(editForm.noticePeriodDays) : null,
        linkedinUrl: editForm.linkedinUrl || null,
        source: editForm.source || null,
        notes: editForm.notes || null,
      }),
    onSuccess: () => {
      toast.success('Candidate profile updated');
      setEditOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error('Update failed', getErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      api.post(`/talent/candidates/${id}/applications`, {
        jobOpeningId: assignJobId,
        notes: assignNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Candidate assigned to job opening');
      setAssignOpen(false);
      setAssignJobId('');
      setAssignNotes('');
      invalidateAll();
    },
    onError: (err) => toast.error('Assignment failed', getErrorMessage(err)),
  });

  const resumeMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.upload(`/talent/candidates/${id}/resume`, fd);
    },
    onSuccess: () => {
      toast.success('Resume uploaded securely');
      invalidateAll();
    },
    onError: (err) => toast.error('Upload failed', getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: () => api.delete(`/talent/candidates/${id}`),
    onSuccess: () => {
      toast.success('Candidate archived');
      invalidateAll();
      router.push('/recruitment/candidates');
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err)),
  });

  const offerStatusMutation = useMutation({
    mutationFn: ({ offerId, status, reason }: { offerId: string; status: string; reason?: string }) =>
      api.patch(`/talent/offers/${offerId}`, {
        status,
        declinedReason: status === 'DECLINED' ? reason : undefined,
        withdrawalReason: status === 'WITHDRAWN' ? reason : undefined,
      }),
    onSuccess: () => {
      toast.success('Offer updated');
      invalidateAll();
    },
    onError: (err) => toast.error('Offer update failed', getErrorMessage(err)),
  });

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell space-y-4">
        <TalentNav />
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const cand = query.data;

  return (
    <div className="page-shell space-y-5">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/recruitment/candidates">
            <ArrowLeft className="h-4 w-4" /> Back to Candidates
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow={`Candidate Profile · ${cand.jobOpening?.code ?? 'Unassigned'}`}
        title={`${cand.firstName} ${cand.lastName}`}
        description={`${cand.email} · ${cand.phone}${cand.currentCompany ? ` · ${cand.currentCompany}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={cand.stage} />
            {cand.hasResume || cand.resumeFileName ? (
              <Button variant="outline" size="sm" onClick={() => void downloadCandidateResume(cand.id, toast)}>
                <Download className="h-4 w-4" /> Resume
              </Button>
            ) : null}
            {canUpdate ? (
              <>
                <Button variant="outline" size="sm" onClick={() => openEditModal(cand)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => setAssignOpen(true)}>
                  <Briefcase className="h-4 w-4" /> Assign Job
                </Button>
                {!cand.convertedEmployee && cand.stage !== 'HIRED' ? (
                  <Button variant="outline" size="sm" onClick={() => setStageModalOpen(true)}>
                    Move Stage
                  </Button>
                ) : null}
              </>
            ) : null}
            {canApproveOffers && !cand.convertedEmployee && cand.stage !== 'HIRED' && cand.stage !== 'REJECTED' ? (
              <Button variant="outline" size="sm" onClick={() => setOfferModalOpen(true)}>
                <FileBadge className="h-4 w-4" /> Issue Offer
              </Button>
            ) : null}
            {canConvert && !cand.convertedEmployee && cand.stage !== 'REJECTED' ? (
              <Button size="sm" onClick={() => setConvertModalOpen(true)}>
                <UserCheck className="h-4 w-4" /> Convert to Employee
              </Button>
            ) : null}
            {canDelete && !cand.convertedEmployee && !cand.isArchived ? (
              <Button variant="ghost" size="icon-sm" className="text-danger" onClick={() => setArchiveConfirm(true)}>
                <Archive className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        }
      />

      <TalentNav />

      {cand.convertedEmployee ? (
        <Card className="border-success/40 bg-success-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" />
              Hired & Converted into Employee {cand.convertedEmployee.employeeCode} ({cand.convertedEmployee.workEmail})
            </div>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={`/employees/${cand.convertedEmployee.id}`}>View Employee Profile</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/onboarding">View Onboarding</Link>
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="applications">Applications & History</TabsTrigger>
          <TabsTrigger value="interviews">Interviews ({cand.interviews?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="offers">Offers ({cand.offers?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({cand.documents?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Contact & Background</CardTitle></CardHeader>
            <CardContent className="divide-y divide-border/60 text-sm">
              <DetailRow label="Email" value={cand.email} />
              <DetailRow label="Phone" value={cand.phone} />
              <DetailRow label="Location" value={cand.location ?? '—'} />
              <DetailRow label="Current Company" value={cand.currentCompany ?? '—'} />
              <DetailRow label="Experience" value={cand.totalExperienceYrs ? `${cand.totalExperienceYrs} years` : '—'} />
              <DetailRow label="Qualifications" value={cand.qualifications ?? '—'} />
              <DetailRow label="Source" value={cand.source ?? '—'} />
              <DetailRow label="LinkedIn" value={cand.linkedinUrl ?? '—'} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Compensation, Skills & Notes</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="divide-y divide-border/60">
                <DetailRow label="Primary Opening" value={cand.jobOpening?.title ?? '—'} />
                <DetailRow label="Current CTC" value={formatCurrency(cand.currentCtc)} />
                <DetailRow label="Expected CTC" value={formatCurrency(cand.expectedCtc)} />
                <DetailRow
                  label="Notice Period"
                  value={cand.noticePeriodDays !== null && cand.noticePeriodDays !== undefined ? `${cand.noticePeriodDays} days` : '—'}
                />
                {cand.rejectionReason ? <DetailRow label="Rejection Reason" value={cand.rejectionReason} /> : null}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Skills</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(cand.skills ?? []).length === 0 ? (
                    <span className="text-xs text-muted-foreground">No skills listed</span>
                  ) : (
                    (cand.skills ?? []).map((s) => (
                      <Badge key={s} variant="secondary">{s}</Badge>
                    ))
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Notes</p>
                <p className="mt-1 whitespace-pre-line text-foreground">{cand.notes || 'No notes added yet.'}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="applications" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Job Applications</CardTitle>
              {canUpdate ? (
                <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Assign Job
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(cand.applications ?? []).length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">No job applications linked.</p>
              ) : (
                (cand.applications ?? []).map((app) => (
                  <div key={app.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium">{app.jobOpening?.title ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">
                        {app.jobOpening?.code} · Applied {formatDate(app.appliedAt)}
                      </p>
                    </div>
                    <StatusBadge status={app.stage} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Stage Transition History</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {(cand.stageHistory ?? []).length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">No stage transitions logged.</p>
              ) : (
                (cand.stageHistory ?? []).map((h) => (
                  <div key={h.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {h.fromStage ? (
                          <>
                            <StatusBadge status={h.fromStage} />
                            <span>→</span>
                          </>
                        ) : null}
                        <StatusBadge status={h.toStage} />
                      </div>
                      <span className="text-2xs text-muted-foreground">{formatDateTime(h.createdAt)}</span>
                    </div>
                    {h.rejectionReason ? <p className="mt-1 text-danger">Rejection: {h.rejectionReason}</p> : null}
                    {h.notes ? <p className="mt-1 text-foreground">{h.notes}</p> : null}
                    <p className="mt-1 text-2xs text-muted-foreground">Actor: {h.changedBy?.email ?? 'System'}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="interviews">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Interview History & Feedback</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href="/recruitment/interviews">Manage Interviews</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {(cand.interviews ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No interviews scheduled yet.</p>
              ) : (
                (cand.interviews ?? []).map((iv) => (
                  <div key={iv.id} className="space-y-2 rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{iv.roundName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(iv.scheduledAt)} ({iv.durationMinutes} min) · {iv.mode}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {iv.rating ? <Badge variant="secondary">Avg {iv.rating}/5</Badge> : null}
                        <StatusBadge status={iv.status} />
                      </div>
                    </div>
                    {(iv.feedbacks ?? []).map((fb) => (
                      <div key={fb.id} className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">
                            {fb.interviewer ? `${fb.interviewer.firstName} ${fb.interviewer.lastName}` : fb.submittedBy?.email ?? 'Reviewer'}
                          </span>
                          <span className="font-semibold">{fb.rating}/5 · {fb.recommendation.replaceAll('_', ' ')}</span>
                        </div>
                        <p className="mt-1 text-muted-foreground">{fb.comments}</p>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="offers">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Offers Issued</CardTitle>
              {canApproveOffers && !cand.convertedEmployee ? (
                <Button size="sm" onClick={() => setOfferModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Generate Offer
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3">
              {(cand.offers ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No offers issued yet.</p>
              ) : (
                (cand.offers ?? []).map((offer) => (
                  <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <div>
                      <p className="font-medium">
                        {offer.offerNumber || 'Offer'} · {offer.offeredPosition || offer.jobOpening?.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        CTC: {formatCurrency(offer.offeredAnnualCtc)} · Joining: {formatDate(offer.proposedJoiningDate)} · Expires: {formatDate(offer.expiresAt)}
                      </p>
                      {offer.remarks ? <p className="mt-1 text-xs text-foreground">{offer.remarks}</p> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={offer.status} />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void downloadOfferLetterPdf(offer.id, offer.offerNumber, toast)}
                      >
                        <Download className="h-3.5 w-3.5" /> Offer PDF
                      </Button>
                      {canApproveOffers && offer.status === 'SENT' ? (
                        <Button
                          size="sm"
                          onClick={() => offerStatusMutation.mutate({ offerId: offer.id, status: 'ACCEPTED' })}
                        >
                          Mark Accepted
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Candidate Documents & Resumes</CardTitle>
              {canUpdate ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium hover:bg-muted">
                  <Upload className="h-3.5 w-3.5" /> Upload PDF / DOCX
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) resumeMutation.mutate(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2">
              {(cand.documents ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No resume or documents uploaded yet.</p>
              ) : (
                (cand.documents ?? []).map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <div>
                      <p className="text-sm font-medium">{doc.fileName}</p>
                      <p className="text-xs text-muted-foreground">
                        {doc.category} · {Math.max(1, Math.round(doc.fileSizeBytes / 1024))} KB · {formatDateTime(doc.createdAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void downloadCandidateResume(cand.id, toast, doc.id)}
                    >
                      <Download className="h-3.5 w-3.5" /> Signed Download
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardHeader><CardTitle>Recruitment Activity Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(cand.activities ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No activities recorded yet.</p>
              ) : (
                (cand.activities ?? []).map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                    <div>
                      <p className="font-medium text-foreground">{act.title}</p>
                      {act.description ? <p className="text-muted-foreground">{act.description}</p> : null}
                      <p className="text-2xs text-muted-foreground">{act.actor?.email ?? 'System'}</p>
                    </div>
                    <span className="shrink-0 text-2xs text-muted-foreground">{relativeTime(act.createdAt)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Edit Candidate Profile</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="First name" required>
              <Input value={editForm.firstName ?? ''} onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })} />
            </Field>
            <Field label="Last name" required>
              <Input value={editForm.lastName ?? ''} onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })} />
            </Field>
            <Field label="Email" required>
              <Input type="email" value={editForm.email ?? ''} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            </Field>
            <Field label="Phone" required>
              <Input value={editForm.phone ?? ''} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            </Field>
            <Field label="Location">
              <Input value={editForm.location ?? ''} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} />
            </Field>
            <Field label="Current company">
              <Input value={editForm.currentCompany ?? ''} onChange={(e) => setEditForm({ ...editForm, currentCompany: e.target.value })} />
            </Field>
            <Field label="Experience (yrs)">
              <Input type="number" step="0.5" value={editForm.totalExperienceYrs ?? ''} onChange={(e) => setEditForm({ ...editForm, totalExperienceYrs: e.target.value })} />
            </Field>
            <Field label="Notice period (days)">
              <Input type="number" value={editForm.noticePeriodDays ?? ''} onChange={(e) => setEditForm({ ...editForm, noticePeriodDays: e.target.value })} />
            </Field>
            <Field label="Current CTC (INR)">
              <Input type="number" value={editForm.currentCtc ?? ''} onChange={(e) => setEditForm({ ...editForm, currentCtc: e.target.value })} />
            </Field>
            <Field label="Expected CTC (INR)">
              <Input type="number" value={editForm.expectedCtc ?? ''} onChange={(e) => setEditForm({ ...editForm, expectedCtc: e.target.value })} />
            </Field>
            <Field label="Qualifications" className="sm:col-span-2">
              <Input value={editForm.qualifications ?? ''} onChange={(e) => setEditForm({ ...editForm, qualifications: e.target.value })} />
            </Field>
            <Field label="Skills (comma-separated)" className="sm:col-span-2">
              <Input value={editForm.skillsText ?? ''} onChange={(e) => setEditForm({ ...editForm, skillsText: e.target.value })} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <textarea
                rows={3}
                value={editForm.notes ?? ''}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="w-full rounded-lg border border-input bg-surface p-2.5 text-sm"
              />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button disabled={editMutation.isPending} onClick={() => editMutation.mutate()}>
              {editMutation.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign to Additional Job Opening</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="Job opening" required>
              <EntitySelect value={assignJobId} onValueChange={setAssignJobId} options={jobs} placeholder="Select job opening" />
            </Field>
            <Field label="Assignment notes">
              <Input value={assignNotes} onChange={(e) => setAssignNotes(e.target.value)} placeholder="Recommended for parallel team" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button disabled={!assignJobId || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <StageTransitionDialog
        candidate={stageModalOpen ? cand : null}
        onClose={() => setStageModalOpen(false)}
      />
      <GenerateOfferDialog
        open={offerModalOpen}
        candidate={cand}
        onClose={() => setOfferModalOpen(false)}
      />
      <ConvertCandidateDialog
        candidate={convertModalOpen ? cand : null}
        onClose={() => setConvertModalOpen(false)}
      />

      <ConfirmDialog
        open={archiveConfirm}
        onOpenChange={setArchiveConfirm}
        title={`Archive ${cand.firstName} ${cand.lastName}?`}
        description="Archived candidates are hidden from active searches while preserving historical interview and application records."
        confirmLabel="Archive candidate"
        destructive
        onConfirm={async () => {
          await archiveMutation.mutateAsync();
        }}
      />
    </div>
  );
}
