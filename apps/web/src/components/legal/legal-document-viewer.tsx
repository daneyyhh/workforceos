'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Cookie,
  Edit3,
  FileText,
  History,
  Lock,
  Mail,
  Plus,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useCookieConsent } from '@/components/providers/cookie-consent-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
  DataRetentionRuleItem,
  LegalConsentStatusItem,
  LegalDocumentDetailResponse,
} from './legal-types';

export function LegalDocumentViewer({ slug }: { slug: string }) {
  const { me } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const {
    state: cookieState,
    openPreferences,
    acceptAll,
    rejectOptional,
    withdrawOptional,
    saving: cookieSaving,
  } = useCookieConsent();

  const [selectedVersionParam, setSelectedVersionParam] = useState<string | undefined>(undefined);
  const [consentSubmitting, setConsentSubmitting] = useState(false);

  // HR Admin: publish new version dialog
  const [publishOpen, setPublishOpen] = useState(false);
  const [newVersion, setNewVersion] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newEffectiveDate, setNewEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSectionHeading, setNewSectionHeading] = useState('');
  const [newSectionBody, setNewSectionBody] = useState('');
  const [publishing, setPublishing] = useState(false);

  // HR Admin: edit retention rule dialog
  const [editingRule, setEditingRule] = useState<DataRetentionRuleItem | null>(null);
  const [ruleMonths, setRuleMonths] = useState('');
  const [ruleLegalBasis, setRuleLegalBasis] = useState('');
  const [ruleDisposalMethod, setRuleDisposalMethod] = useState('');
  const [ruleReference, setRuleReference] = useState('');
  const [ruleDeletable, setRuleDeletable] = useState(false);
  const [ruleDescription, setRuleDescription] = useState('');
  const [savingRule, setSavingRule] = useState(false);

  const adminUser = isHrAdmin(me);

  const docQuery = useQuery({
    queryKey: ['legal-doc', slug, selectedVersionParam ?? 'current'],
    queryFn: async () => {
      const res = await api.get<LegalDocumentDetailResponse>(`/legal/documents/${slug}`, {
        version: selectedVersionParam,
      });
      return res.data;
    },
  });

  const consentsQuery = useQuery({
    queryKey: ['legal-consents-me', me?.id],
    enabled: Boolean(me),
    queryFn: async () => {
      const res = await api.get<{ summary: LegalConsentStatusItem[] }>('/legal/consents/me');
      return res.data;
    },
  });

  const data = docQuery.data;
  const doc = data?.document;
  const activeVersion = data?.selectedVersion;
  const myDocConsent = consentsQuery.data?.summary.find(
    (item) => item.documentType === doc?.type,
  );

  async function handleConsentAction(accepted: boolean) {
    if (!doc) return;
    setConsentSubmitting(true);
    try {
      await api.post('/legal/consents', {
        documentType: doc.type,
        version: activeVersion?.version ?? doc.currentVersion,
        accepted,
        consentMethod: 'POLICY_PAGE_EXPLICIT',
      });
      await queryClient.invalidateQueries({ queryKey: ['legal-consents-me'] });
      toast({
        title: accepted ? 'Policy acknowledgement saved' : 'Consent withdrawn',
        description: accepted
          ? `Recorded your acceptance of ${doc.title} v${activeVersion?.version ?? doc.currentVersion}.`
          : `Withdrew optional consent for ${doc.title}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Unable to update consent', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setConsentSubmitting(false);
    }
  }

  function openPublishDialog() {
    if (!doc || !activeVersion) return;
    const parts = doc.currentVersion.split('.');
    const minor = Number(parts[1] ?? 0);
    const suggested = Number.isNaN(minor) ? `${doc.currentVersion}.1` : `${parts[0]}.${minor + 1}`;
    setNewVersion(suggested);
    setNewTitle(doc.title);
    setNewSummary('');
    setNewEffectiveDate(new Date().toISOString().slice(0, 10));
    setNewSectionHeading('Policy Revision Addendum');
    setNewSectionBody('');
    setPublishOpen(true);
  }

  async function submitNewVersion() {
    if (!doc || !activeVersion) return;
    setPublishing(true);
    try {
      const nextSections = [...activeVersion.sections];
      if (newSectionHeading.trim() && newSectionBody.trim()) {
        nextSections.push({
          id: `revision-${newVersion.replace(/[^a-zA-Z0-9]/g, '-')}`,
          heading: `${nextSections.length + 1}. ${newSectionHeading.trim()}`,
          paragraphs: newSectionBody
            .split('\n\n')
            .map((p) => p.trim())
            .filter(Boolean),
        });
      }
      await api.post(`/legal/documents/${slug}/versions`, {
        version: newVersion.trim(),
        title: newTitle.trim(),
        summaryOfChanges: newSummary.trim(),
        effectiveDate: newEffectiveDate,
        sections: nextSections,
      });
      setPublishOpen(false);
      setSelectedVersionParam(undefined);
      await queryClient.invalidateQueries({ queryKey: ['legal-doc', slug] });
      await queryClient.invalidateQueries({ queryKey: ['legal-overview'] });
      toast({
        title: 'New policy version published',
        description: `${doc.title} updated to v${newVersion.trim()}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Publish failed', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setPublishing(false);
    }
  }

  function openRuleEditor(rule: DataRetentionRuleItem) {
    setEditingRule(rule);
    setRuleMonths(String(rule.retentionMonths));
    setRuleLegalBasis(rule.legalBasis);
    setRuleDisposalMethod(rule.disposalMethod);
    setRuleReference(rule.statutoryReference ?? '');
    setRuleDeletable(rule.isDeletableOnRequest);
    setRuleDescription(rule.description);
  }

  async function saveRetentionRule() {
    if (!editingRule) return;
    setSavingRule(true);
    try {
      await api.patch(`/legal/retention-rules/${editingRule.id}`, {
        retentionMonths: Number(ruleMonths),
        legalBasis: ruleLegalBasis,
        disposalMethod: ruleDisposalMethod,
        statutoryReference: ruleReference,
        isDeletableOnRequest: ruleDeletable,
        description: ruleDescription,
      });
      setEditingRule(null);
      await queryClient.invalidateQueries({ queryKey: ['legal-doc', slug] });
      await queryClient.invalidateQueries({ queryKey: ['legal-overview'] });
      toast({ title: 'Retention schedule updated', variant: 'success' });
    } catch (err) {
      toast({ title: 'Update failed', description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setSavingRule(false);
    }
  }

  if (docQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-96 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (docQuery.isError || !data || !doc || !activeVersion) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <Alert variant="danger" title="Could not load legal document">
          {getErrorMessage(docQuery.error)}
        </Alert>
      </div>
    );
  }

  const isHistoricalView = !activeVersion.isCurrent;

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-6 py-8 print:py-2">
      {/* Executive Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 shadow-sm lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={activeVersion.isCurrent ? 'default' : 'warning'}>
              {activeVersion.isCurrent
                ? `Current Version v${activeVersion.version}`
                : `Archived Version v${activeVersion.version}`}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              Effective {formatDate(activeVersion.effectiveDate)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5" />
              {doc.contactEmail}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{doc.title}</h1>
          {doc.subtitle ? <p className="max-w-3xl text-sm text-muted-foreground">{doc.subtitle}</p> : null}
          <p className="text-xs text-muted-foreground">
            Governance Owner: <span className="font-medium text-foreground">{doc.ownerTitle}</span> ·
            Entity:{' '}
            <span className="font-medium text-foreground">
              {data.company?.legalName || data.company?.companyName || 'WorkforceOS'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
          {adminUser ? (
            <Button
              type="button"
              size="sm"
              data-testid="publish-legal-version-btn"
              onClick={openPublishDialog}
            >
              <Plus className="h-3.5 w-3.5" />
              Publish New Version
            </Button>
          ) : null}
        </div>
      </div>

      {isHistoricalView ? (
        <Alert variant="warning" title={`Viewing archived version v${activeVersion.version}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              This version was superseded by v{doc.currentVersion} (effective{' '}
              {formatDate(doc.effectiveDate)}).
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSelectedVersionParam(undefined)}
            >
              View Current v{doc.currentVersion}
            </Button>
          </div>
        </Alert>
      ) : null}

      {/* Consent bar for authenticated users */}
      {me && doc.requiresConsent ? (
        <Card className="border-primary/20 bg-primary-muted/20 print:hidden">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <p className="text-sm font-semibold text-foreground">
                  Your Consent & Acknowledgement Status
                </p>
                {myDocConsent?.acceptedCurrentVersion ? (
                  <Badge variant="success">Accepted v{doc.currentVersion}</Badge>
                ) : myDocConsent?.latestStatus === 'WITHDRAWN' ? (
                  <Badge variant="danger">Withdrawn</Badge>
                ) : (
                  <Badge variant="warning">Pending Acknowledgement</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {myDocConsent?.lastActionAt
                  ? `Last recorded action on ${formatDateTime(myDocConsent.lastActionAt)}.`
                  : 'You have not yet recorded explicit portal acknowledgement for the current version.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {!myDocConsent?.acceptedCurrentVersion ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={consentSubmitting}
                  data-testid="accept-legal-policy-btn"
                  onClick={() => void handleConsentAction(true)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Acknowledge & Accept v{activeVersion.version}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={consentSubmitting}
                  onClick={() => void handleConsentAction(false)}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Withdraw Optional Consent
                </Button>
              )}
              <Button asChild variant="outline" size="sm">
                <Link href="/legal/requests">Consent History & Privacy Requests</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Interactive Cookie Control Center embedded directly on Cookie Policy page */}
      {doc.type === 'COOKIE_POLICY' ? (
        <Card data-testid="cookie-policy-controls-card" className="border-primary/25">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Cookie className="h-5 w-5 text-primary" />
                  Your Active Cookie Preferences
                </CardTitle>
                <CardDescription>
                  Control optional cookies or withdraw consent anytime. Non-essential cookies remain
                  strictly blocked unless opted in.
                </CardDescription>
              </div>
              <Badge variant={cookieState.nonEssentialActive ? 'default' : 'success'}>
                Status: {cookieState.consentStatus.replace('_', ' ')}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Essential & Auth</span>
                  <Badge variant="success">Active</Badge>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Required for HttpOnly session & consent.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Functional</span>
                  <Badge variant={cookieState.functional ? 'default' : 'secondary'}>
                    {cookieState.functional ? 'Enabled' : 'Blocked'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Optional UI layout settings.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Analytics</span>
                  <Badge variant={cookieState.analytics ? 'default' : 'secondary'}>
                    {cookieState.analytics ? 'Enabled' : 'Blocked'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Opt-in diagnostic telemetry.</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Marketing</span>
                  <Badge variant={cookieState.marketing ? 'default' : 'secondary'}>
                    {cookieState.marketing ? 'Enabled' : 'Blocked'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Zero external ad trackers deployed.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cookieSaving}
                onClick={openPreferences}
                data-testid="policy-open-cookie-prefs-btn"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customize Preferences
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={cookieSaving}
                onClick={() => void rejectOptional()}
              >
                Reject Optional
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={cookieSaving}
                onClick={() => void acceptAll()}
              >
                Accept All
              </Button>
              {cookieState.nonEssentialActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={cookieSaving}
                  data-testid="policy-withdraw-cookie-consent-btn"
                  className="text-danger hover:bg-danger-muted hover:text-danger"
                  onClick={() => void withdrawOptional()}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Withdraw Optional Cookie Consent
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Main Content Layout: Sticky Contents + Clause Sections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block print:hidden">
          <div className="sticky top-28 rounded-xl border border-border bg-surface p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Contents
            </p>
            <nav className="space-y-1.5">
              {activeVersion.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {section.heading}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0 space-y-5 break-words">
          <Card>
            <CardContent className="divide-y divide-border p-6">
              {activeVersion.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-28 py-5 first:pt-0 last:pb-0"
                >
                  <h2 className="text-base font-semibold text-foreground">{section.heading}</h2>
                  {section.summary ? (
                    <p className="mt-1 text-xs font-medium text-primary">{section.summary}</p>
                  ) : null}
                  <div className="mt-2.5 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                    {section.paragraphs.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>
                  {section.bullets && section.bullets.length > 0 ? (
                    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ))}
            </CardContent>
          </Card>

          {/* Cookie Inventory Table on Cookie Policy */}
          {data.cookieInventory ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4 text-primary" />
                  Detailed Cookie & Session Inventory
                </CardTitle>
                <CardDescription>
                  Complete inventory of browser cookies and storage keys used across WorkforceOS.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Cookie / Key</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium">Purpose</th>
                      <th className="py-2 pr-3 font-medium">Duration</th>
                      <th className="py-2 font-medium">Default State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.cookieInventory.map((cookie) => (
                      <tr key={cookie.name}>
                        <td className="py-2.5 pr-3 font-mono font-medium text-foreground">
                          {cookie.name}
                          {cookie.httpOnly ? (
                            <span className="ml-1.5 rounded bg-muted px-1 py-0.5 text-[10px] font-sans text-muted-foreground">
                              HttpOnly
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant={cookie.requiresConsent ? 'secondary' : 'success'}>
                            {cookie.category}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{cookie.purpose}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{cookie.duration}</td>
                        <td className="py-2.5">
                          <Badge variant={cookie.activeByDefault ? 'default' : 'outline'}>
                            {cookie.activeByDefault ? 'Always Active' : 'Blocked Until Consent'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          {/* Data Retention Schedule Table on Data Retention Policy */}
          {data.retentionRules ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="h-4 w-4 text-primary" />
                  Live Data Retention Schedule
                </CardTitle>
                <CardDescription>
                  Statutory retention rules enforced during employee lifecycle archival and Deletion
                  Request evaluations.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium">Legal Basis</th>
                      <th className="py-2 pr-3 font-medium">Retention</th>
                      <th className="py-2 pr-3 font-medium">Early Deletion</th>
                      <th className="py-2 pr-3 font-medium">Disposal Method</th>
                      {adminUser ? <th className="py-2 text-right font-medium print:hidden">Action</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.retentionRules.map((rule) => (
                      <tr key={rule.id}>
                        <td className="py-3 pr-3 align-top">
                          <p className="font-semibold text-foreground">{rule.categoryName}</p>
                          <p className="mt-0.5 text-muted-foreground">{rule.dataTypes}</p>
                        </td>
                        <td className="py-3 pr-3 align-top text-muted-foreground">
                          <p>{rule.legalBasis}</p>
                          {rule.statutoryReference ? (
                            <p className="mt-0.5 font-medium text-foreground">{rule.statutoryReference}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 align-top font-semibold text-foreground whitespace-nowrap">
                          {rule.retentionMonths >= 12
                            ? `${(rule.retentionMonths / 12).toFixed(rule.retentionMonths % 12 === 0 ? 0 : 1)} yrs (${rule.retentionMonths}m)`
                            : `${rule.retentionMonths} mos`}
                        </td>
                        <td className="py-3 pr-3 align-top">
                          <Badge variant={rule.isDeletableOnRequest ? 'success' : 'warning'}>
                            {rule.isDeletableOnRequest ? 'Deletable' : 'Statutory Lock'}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3 align-top text-muted-foreground">{rule.disposalMethod}</td>
                        {adminUser ? (
                          <td className="py-3 text-right align-top print:hidden">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openRuleEditor(rule)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          {/* Version History Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4 text-primary" />
                Legal Version History
              </CardTitle>
              <CardDescription>
                Inspect previous published revisions and release summaries for {doc.title}.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Version</th>
                    <th className="py-2 pr-3 font-medium">Effective Date</th>
                    <th className="py-2 pr-3 font-medium">Summary of Changes</th>
                    <th className="py-2 pr-3 font-medium">Publisher</th>
                    <th className="py-2 text-right font-medium print:hidden">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.versionHistory.map((ver) => (
                    <tr key={ver.id}>
                      <td className="py-2.5 pr-3 font-medium text-foreground">
                        v{ver.version}{' '}
                        {ver.isCurrent ? <Badge variant="success">Current</Badge> : null}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {formatDate(ver.effectiveDate)}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">{ver.summaryOfChanges}</td>
                      <td className="py-2.5 pr-3 text-muted-foreground">{ver.publishedByName}</td>
                      <td className="py-2.5 text-right print:hidden">
                        <Button
                          type="button"
                          variant={activeVersion.version === ver.version ? 'secondary' : 'outline'}
                          size="sm"
                          onClick={() =>
                            setSelectedVersionParam(ver.isCurrent ? undefined : ver.version)
                          }
                        >
                          <FileText className="h-3 w-3" />
                          {activeVersion.version === ver.version ? 'Viewing' : `View v${ver.version}`}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Bottom Data Subject Rights CTA */}
          <Card className="border-border bg-muted/30 print:hidden">
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Need to access, correct, or delete your personal information?
                </p>
                <p className="text-xs text-muted-foreground">
                  Submit an audited Data Subject Request or manage your active consents inside the
                  Privacy Requests Portal.
                </p>
              </div>
              <Button asChild size="sm">
                <Link href="/legal/requests">Open Privacy Requests Portal</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* HR Admin Publish Version Modal */}
      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Publish New Version — {doc.title}</DialogTitle>
            <DialogDescription>
              Superseding current version v{doc.currentVersion}. Historical versions remain archived.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Version Tag" required>
                <Input
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="2.1"
                />
              </Field>
              <Field label="Effective Date" required>
                <Input
                  type="date"
                  value={newEffectiveDate}
                  onChange={(e) => setNewEffectiveDate(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Document Title" required>
              <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            </Field>
            <Field label="Summary of Changes" required>
              <Textarea
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Describe what changed in this policy revision..."
              />
            </Field>
            <Field label="Add New Clause Heading (optional)">
              <Input
                value={newSectionHeading}
                onChange={(e) => setNewSectionHeading(e.target.value)}
                placeholder="e.g. Updated Data Retention Addendum"
              />
            </Field>
            <Field label="Add New Clause Body (optional)">
              <Textarea
                value={newSectionBody}
                onChange={(e) => setNewSectionBody(e.target.value)}
                placeholder="Enter details for the new policy clause..."
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPublishOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={publishing || !newVersion.trim() || newSummary.trim().length < 5}
              onClick={() => void submitNewVersion()}
            >
              {publishing ? 'Publishing…' : `Publish v${newVersion || 'New'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HR Admin Edit Retention Rule Modal */}
      <Dialog open={Boolean(editingRule)} onOpenChange={(open) => !open && setEditingRule(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Retention Rule</DialogTitle>
            <DialogDescription>{editingRule?.categoryName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Retention Months" required>
                <Input
                  type="number"
                  min={1}
                  max={240}
                  value={ruleMonths}
                  onChange={(e) => setRuleMonths(e.target.value)}
                />
              </Field>
              <Field label="Statutory Reference">
                <Input value={ruleReference} onChange={(e) => setRuleReference(e.target.value)} />
              </Field>
            </div>
            <Field label="Legal Basis" required>
              <Input value={ruleLegalBasis} onChange={(e) => setRuleLegalBasis(e.target.value)} />
            </Field>
            <Field label="Disposal Method" required>
              <Input
                value={ruleDisposalMethod}
                onChange={(e) => setRuleDisposalMethod(e.target.value)}
              />
            </Field>
            <Field label="Policy Description" required>
              <Textarea value={ruleDescription} onChange={(e) => setRuleDescription(e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={ruleDeletable}
                onChange={(e) => setRuleDeletable(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
              Allow immediate erasure on Data Deletion Request (no statutory hold)
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditingRule(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={savingRule} onClick={() => void saveRetentionRule()}>
              {savingRule ? 'Saving…' : 'Save Rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
