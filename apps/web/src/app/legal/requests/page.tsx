'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Cookie,
  Download,
  Eye,
  FileCheck2,
  History,
  Lock,
  Plus,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useCookieConsent } from '@/components/providers/cookie-consent-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { isHrAdmin } from '@/lib/permissions';
import type {
  DataSubjectRequestItem,
  DataSubjectRequestStatus,
  DataSubjectRequestType,
  LegalConsentHistoryItem,
  LegalConsentStatusItem,
  LegalDocumentType,
} from '@/components/legal/legal-types';

const TARGET_FIELD_OPTIONS = [
  'Personal Email & Phone',
  'Residential & Emergency Address',
  'Attendance & Geofence Logs',
  'Payslips & Statutory Registers',
  'Consent & Cookie Audit History',
  'Profile Demographics',
];

export default function PrivacyRequestsPage() {
  const { me, loading } = useAuth();
  const { state: cookieState, openPreferences, withdrawOptional } = useCookieConsent();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const adminUser = isHrAdmin(me);

  // Request creation state
  const [createOpen, setCreateOpen] = useState(false);
  const [requestType, setRequestType] = useState<DataSubjectRequestType>('ACCESS');
  const [selectedFields, setSelectedFields] = useState<string[]>([
    'Personal Email & Phone',
    'Attendance & Geofence Logs',
  ]);
  const [description, setDescription] = useState('');
  const [justification, setJustification] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Filter & Admin review state
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [reviewingItem, setReviewingItem] = useState<DataSubjectRequestItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<DataSubjectRequestStatus>('COMPLETED');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [retentionReason, setRetentionReason] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Snapshot preview
  const [previewItem, setPreviewItem] = useState<DataSubjectRequestItem | null>(null);

  const [consentWorkingType, setConsentWorkingType] = useState<string | null>(null);

  const consentsQuery = useQuery({
    queryKey: ['legal-consents-me', me?.id],
    enabled: Boolean(me),
    queryFn: async () => {
      const res = await api.get<{
        summary: LegalConsentStatusItem[];
        history: LegalConsentHistoryItem[];
      }>('/legal/consents/me');
      return res.data;
    },
  });

  const requestsQuery = useQuery({
    queryKey: ['legal-dsr-list', me?.id, statusFilter],
    enabled: Boolean(me),
    queryFn: async () => {
      const res = await api.get<DataSubjectRequestItem[]>('/legal/requests', {
        status: statusFilter || undefined,
      });
      return res.data;
    },
  });

  async function toggleConsent(docType: LegalDocumentType, version: string, accepted: boolean) {
    setConsentWorkingType(docType);
    try {
      await api.post('/legal/consents', {
        documentType: docType,
        version,
        accepted,
        consentMethod: 'PRIVACY_CENTER',
      });
      await queryClient.invalidateQueries({ queryKey: ['legal-consents-me'] });
      toast({
        title: accepted ? 'Consent recorded' : 'Consent withdrawn',
        description: accepted
          ? `Recorded acceptance for version v${version}.`
          : 'Recorded withdrawal in audit history.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Could not update consent', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setConsentWorkingType(null);
    }
  }

  function toggleField(field: string) {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((item) => item !== field) : [...prev, field],
    );
  }

  async function submitPrivacyRequest() {
    setSubmittingRequest(true);
    try {
      await api.post('/legal/requests', {
        requestType,
        targetFields: selectedFields,
        description: description.trim(),
        justification: justification.trim() || undefined,
      });
      setCreateOpen(false);
      setDescription('');
      setJustification('');
      await queryClient.invalidateQueries({ queryKey: ['legal-dsr-list'] });
      toast({
        title: 'Privacy request submitted',
        description: 'Your request has been logged and assigned for HR compliance review.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Submission failed', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setSubmittingRequest(false);
    }
  }

  function openReviewDialog(item: DataSubjectRequestItem) {
    setReviewingItem(item);
    setReviewStatus(
      item.requestType === 'ACCESS'
        ? 'COMPLETED'
        : item.requestType === 'DELETION'
          ? 'PARTIALLY_FULFILLED'
          : 'COMPLETED',
    );
    setResolutionNotes(
      item.requestType === 'ACCESS'
        ? 'Verified identity and generated structured personal data export from PostgreSQL.'
        : item.requestType === 'CORRECTION'
          ? 'Verified supporting employee profile correction and updated HR records.'
          : 'Cleared optional non-statutory preferences while preserving mandatory Indian payroll/tax retention records.',
    );
    setRetentionReason(item.retentionExceptionReason ?? '');
  }

  async function submitReview() {
    if (!reviewingItem) return;
    setSavingReview(true);
    try {
      await api.post(`/legal/requests/${reviewingItem.id}/review`, {
        status: reviewStatus,
        resolutionNotes: resolutionNotes.trim(),
        retentionExceptionReason: retentionReason.trim() || undefined,
      });
      setReviewingItem(null);
      await queryClient.invalidateQueries({ queryKey: ['legal-dsr-list'] });
      toast({
        title: 'Privacy request updated',
        description: `${reviewingItem.requestNumber} marked as ${reviewStatus}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Review failed', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setSavingReview(false);
    }
  }

  function downloadSnapshot(item: DataSubjectRequestItem) {
    if (!item.exportedDataSnapshot) return;
    const blob = new Blob([JSON.stringify(item.exportedDataSnapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workforceos-personal-data-${item.requestNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-4 px-6 py-8">
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-12">
        <Card>
          <CardHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
              <Lock className="h-5 w-5" />
            </div>
            <CardTitle>Sign In to Submit or Track Privacy Requests</CardTitle>
            <CardDescription>
              To protect employee confidentiality, Data Access exports, Correction petitions, Deletion
              requests, and Policy Consent logs require an authenticated WorkforceOS session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              If you are an exited employee or external job applicant without active portal access,
              please write to our Data Protection Officer at{' '}
              <a href="mailto:privacy@workforceos.in" className="font-medium text-primary hover:underline">
                privacy@workforceos.in
              </a>{' '}
              for identity-verified fulfillment within 30 calendar days.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/login?next=/legal/requests">Sign In to Continue</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/legal/privacy">Read Privacy Policy</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const consentsSummary = consentsQuery.data?.summary ?? [];
  const consentHistory = consentsQuery.data?.history ?? [];
  const requests = requestsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-6 py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">Consent & Rights Portal</Badge>
            {adminUser ? (
              <Badge variant="success">HR Admin Review Access Enabled</Badge>
            ) : (
              <Badge variant="secondary">Self-Service Scope</Badge>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Consent Management & Data Subject Requests
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage policy acknowledgements, withdraw optional cookie consent, and submit audited
            Data Access, Correction, or Deletion requests.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={openPreferences}>
            <Cookie className="h-3.5 w-3.5" />
            Cookie Settings
          </Button>
          <Button
            type="button"
            size="sm"
            data-testid="open-dsr-modal-btn"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Privacy Request
          </Button>
        </div>
      </div>

      {/* Consent Matrix & Cookie Status */}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-4 w-4 text-primary" />
              Policy Consent Management
            </CardTitle>
            <CardDescription>
              Review and manage your explicit acceptance across WorkforceOS legal agreements.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {consentsSummary.map((item) => (
              <div
                key={item.documentType}
                className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/legal/${item.slug}`}
                      className="text-sm font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {item.title}
                    </Link>
                    <Badge variant="outline" className="text-[11px]">
                      v{item.currentVersion}
                    </Badge>
                    {item.acceptedCurrentVersion ? (
                      <Badge variant="success">Accepted</Badge>
                    ) : item.latestStatus === 'WITHDRAWN' ? (
                      <Badge variant="danger">Withdrawn</Badge>
                    ) : (
                      <Badge variant="warning">Pending</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.lastActionAt
                      ? `Updated ${formatDateTime(item.lastActionAt)} (v${item.lastVersionConsented})`
                      : 'No explicit acknowledgement recorded yet.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!item.acceptedCurrentVersion ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={consentWorkingType === item.documentType}
                      data-testid={`accept-consent-${item.slug}`}
                      onClick={() => void toggleConsent(item.documentType, item.currentVersion, true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept v{item.currentVersion}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={consentWorkingType === item.documentType}
                      data-testid={`withdraw-consent-${item.slug}`}
                      onClick={() => void toggleConsent(item.documentType, item.currentVersion, false)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Withdraw
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Cookie className="h-4 w-4 text-primary" />
              Cookie Consent Record
            </CardTitle>
            <CardDescription>Live preference enforcement across your sessions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Consent State</span>
                <Badge variant={cookieState.nonEssentialActive ? 'default' : 'success'}>
                  {cookieState.consentStatus.replace('_', ' ')}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Functional Cookies</span>
                <span className="font-medium text-foreground">
                  {cookieState.functional ? 'Active' : 'Blocked'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Analytics Cookies</span>
                <span className="font-medium text-foreground">
                  {cookieState.analytics ? 'Active' : 'Blocked'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Marketing Cookies</span>
                <span className="font-medium text-foreground">
                  {cookieState.marketing ? 'Active' : 'Blocked'}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button type="button" variant="outline" size="sm" onClick={openPreferences}>
                Manage Cookie Preferences
              </Button>
              {cookieState.nonEssentialActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger-muted hover:text-danger"
                  onClick={() => void withdrawOptional()}
                >
                  Withdraw Optional Cookies
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Data Subject Requests Tracker & HR Admin Queue */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCheck className="h-4 w-4 text-primary" />
                {adminUser ? 'Organization Data Subject Requests Queue' : 'My Privacy Rights Requests'}
              </CardTitle>
              <CardDescription>
                {adminUser
                  ? 'Review employee Data Access, Correction, and Deletion requests with statutory retention enforcement.'
                  : 'Track submitted Data Access, Correction, and Deletion requests within the 30-day statutory SLA.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter requests by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-md border border-input bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="COMPLETED">Completed</option>
                <option value="PARTIALLY_FULFILLED">Partially Fulfilled</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {requestsQuery.isLoading ? (
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
          ) : requests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <ClipboardCheck className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">No privacy requests found</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Use &ldquo;New Privacy Request&rdquo; above to request a personal data export,
                correction, or deletion.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Request #</th>
                    {adminUser ? <th className="py-2 pr-3 font-medium">Requester</th> : null}
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Details & Resolution</th>
                    <th className="py-2 pr-3 font-medium">Due By</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {requests.map((item) => (
                    <tr key={item.id} data-testid={`dsr-row-${item.requestNumber}`}>
                      <td className="py-3 pr-3 align-top font-mono font-semibold text-foreground">
                        {item.requestNumber}
                        <p className="mt-0.5 font-sans text-[11px] font-normal text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </p>
                      </td>
                      {adminUser ? (
                        <td className="py-3 pr-3 align-top">
                          <p className="font-medium text-foreground">{item.requesterName}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.requesterCode || 'User'} · {item.requesterDepartment || 'Org'}
                          </p>
                        </td>
                      ) : null}
                      <td className="py-3 pr-3 align-top">
                        <Badge variant="outline">{item.requestType}</Badge>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="py-3 pr-3 align-top max-w-md space-y-1">
                        <p className="text-foreground">{item.description}</p>
                        {item.targetFields && item.targetFields.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {item.targetFields.map((f) => (
                              <span
                                key={f}
                                className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {item.resolutionNotes ? (
                          <p className="rounded bg-muted/60 px-2 py-1 text-[11px] text-foreground">
                            <strong>Resolution:</strong> {item.resolutionNotes}
                          </p>
                        ) : null}
                        {item.retentionExceptionReason ? (
                          <p className="rounded bg-warning-muted/60 px-2 py-1 text-[11px] text-warning">
                            <strong>Statutory Retention Hold:</strong>{' '}
                            {item.retentionExceptionReason}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 align-top whitespace-nowrap text-muted-foreground">
                        {formatDate(item.dueByDate)}
                      </td>
                      <td className="py-3 align-top text-right whitespace-nowrap">
                        <div className="flex justify-end gap-1.5">
                          {item.exportedDataSnapshot ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                data-testid={`preview-export-${item.requestNumber}`}
                                onClick={() => setPreviewItem(item)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Inspect
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                data-testid={`download-export-${item.requestNumber}`}
                                onClick={() => downloadSnapshot(item)}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Export JSON
                              </Button>
                            </>
                          ) : null}
                          {adminUser ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              data-testid={`review-dsr-${item.requestNumber}`}
                              onClick={() => openReviewDialog(item)}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Review
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Personal Consent Audit History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            My Consent Audit History
          </CardTitle>
          <CardDescription>
            Chronological log of your policy acceptance and withdrawal actions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {consentHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground">No policy consent events logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Document</th>
                    <th className="py-2 pr-3 font-medium">Version</th>
                    <th className="py-2 pr-3 font-medium">Action</th>
                    <th className="py-2 pr-3 font-medium">Method</th>
                    <th className="py-2 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {consentHistory.slice(0, 12).map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 font-medium text-foreground">
                        {row.documentType.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2 pr-3">v{row.version}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={row.accepted && !row.withdrawnAt ? 'success' : 'danger'}>
                          {row.accepted && !row.withdrawnAt ? 'Accepted' : 'Withdrawn'}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">{row.consentMethod}</td>
                      <td className="py-2 text-muted-foreground">
                        {formatDateTime(row.withdrawnAt ?? row.consentedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Data Subject Request Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg" data-testid="create-dsr-dialog">
          <DialogHeader>
            <DialogTitle>Submit Privacy Rights Request</DialogTitle>
            <DialogDescription>
              All requests are logged in our compliance audit trail with a 30-day statutory SLA.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <Field label="Request Type" required>
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as DataSubjectRequestType)}
                data-testid="dsr-type-select"
                className="flex h-9 w-full rounded-lg border border-input bg-surface px-3 py-1 text-sm text-foreground"
              >
                <option value="ACCESS">Data Access Request (Export Personal Data)</option>
                <option value="CORRECTION">Data Correction Request (Update Inaccurate Data)</option>
                <option value="DELETION">Data Deletion Request (Right to Erasure)</option>
              </select>
            </Field>

            {requestType === 'DELETION' ? (
              <Alert variant="warning" title="Indian Statutory Payroll & Audit Retention Notice">
                Optional preferences can be cleared immediately, while statutory TDS, PF/UAN, ESIC,
                payslip, and security audit records remain locked for 3–8 years under Indian law.
              </Alert>
            ) : null}

            <Field label="Target Data Categories">
              <div className="grid gap-2 sm:grid-cols-2">
                {TARGET_FIELD_OPTIONS.map((field) => (
                  <label
                    key={field}
                    className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-muted/30"
                  >
                    <input
                      type="checkbox"
                      checked={selectedFields.includes(field)}
                      onChange={() => toggleField(field)}
                      className="h-3.5 w-3.5 accent-[#2563EB]"
                    />
                    <span>{field}</span>
                  </label>
                ))}
              </div>
            </Field>

            <Field label="Request Description" required>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                data-testid="dsr-description-input"
                placeholder="Describe the personal records you wish to access, correct, or delete..."
              />
            </Field>

            <Field label="Supporting Context / Reason (Optional)">
              <Input
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="Optional ticket note or correction evidence reference"
              />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={submittingRequest || description.trim().length < 10}
              data-testid="submit-dsr-btn"
              onClick={() => void submitPrivacyRequest()}
            >
              {submittingRequest ? 'Submitting…' : 'Submit Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HR Admin Review Dialog */}
      <Dialog open={Boolean(reviewingItem)} onOpenChange={(open) => !open && setReviewingItem(null)}>
        <DialogContent className="max-w-lg" data-testid="review-dsr-dialog">
          <DialogHeader>
            <DialogTitle>Review Request {reviewingItem?.requestNumber}</DialogTitle>
            <DialogDescription>
              {reviewingItem?.requestType} request from {reviewingItem?.requesterName}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <Field label="Decision Status" required>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as DataSubjectRequestStatus)}
                data-testid="dsr-review-status-select"
                className="flex h-9 w-full rounded-lg border border-input bg-surface px-3 py-1 text-sm text-foreground"
              >
                <option value="IN_REVIEW">In Review</option>
                <option value="COMPLETED">
                  Completed {reviewingItem?.requestType === 'ACCESS' ? '(Auto-Generate Data Export)' : ''}
                </option>
                <option value="PARTIALLY_FULFILLED">
                  Partially Fulfilled (With Statutory Retention Hold)
                </option>
                <option value="REJECTED">Rejected</option>
              </select>
            </Field>

            <Field label="Resolution Notes" required>
              <Textarea
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                data-testid="dsr-resolution-notes-input"
              />
            </Field>

            {reviewStatus === 'PARTIALLY_FULFILLED' || reviewStatus === 'REJECTED' ? (
              <Field label="Statutory Retention Exception Reason">
                <Textarea
                  value={retentionReason}
                  onChange={(e) => setRetentionReason(e.target.value)}
                  placeholder="Cite statutory retention law if certain payroll/tax/audit fields must remain..."
                />
              </Field>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReviewingItem(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={savingReview || resolutionNotes.trim().length < 5}
              data-testid="confirm-dsr-review-btn"
              onClick={() => void submitReview()}
            >
              {savingReview ? 'Saving…' : 'Confirm Decision'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Personal Data Export Snapshot Preview Dialog */}
      <Dialog open={Boolean(previewItem)} onOpenChange={(open) => !open && setPreviewItem(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Personal Data Export — {previewItem?.requestNumber}</DialogTitle>
            <DialogDescription>
              Sanitized PostgreSQL snapshot generated on request fulfillment (secrets & hashes excluded).
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[400px] overflow-auto rounded-lg border border-border bg-slate-950 p-4 text-[11px] text-slate-100">
            {previewItem?.exportedDataSnapshot
              ? JSON.stringify(previewItem.exportedDataSnapshot, null, 2)
              : ''}
          </pre>
          <DialogFooter>
            {previewItem ? (
              <Button type="button" size="sm" onClick={() => downloadSnapshot(previewItem)}>
                <Download className="h-3.5 w-3.5" />
                Download JSON File
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
