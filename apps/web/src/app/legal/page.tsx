'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Clock,
  Cookie,
  FileCheck2,
  FileText,
  History,
  Lock,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { useCookieConsent } from '@/components/providers/cookie-consent-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type {
  CookieCatalogItem,
  DataRetentionRuleItem,
  LegalDocumentSummary,
} from '@/components/legal/legal-types';

interface LegalOverviewResponse {
  company: {
    companyName: string;
    legalName?: string | null;
    email?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  };
  privacyEmail: string;
  dpoTitle: string;
  documents: LegalDocumentSummary[];
  retentionRules: DataRetentionRuleItem[];
  cookieInventory: CookieCatalogItem[];
}

export default function LegalHubPage() {
  const { state: cookieState, openPreferences } = useCookieConsent();

  const overviewQuery = useQuery({
    queryKey: ['legal-overview'],
    queryFn: async () => {
      const res = await api.get<LegalOverviewResponse>('/legal/overview');
      return res.data;
    },
  });

  if (overviewQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-6 py-8">
        <div className="h-36 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-48 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <Alert variant="danger" title="Unable to load Legal & Privacy Hub">
          {getErrorMessage(overviewQuery.error)}
        </Alert>
      </div>
    );
  }

  const { company, privacyEmail, dpoTitle, documents, retentionRules } = overviewQuery.data;

  const allVersionRows = documents
    .flatMap((doc) =>
      (doc.versions ?? []).map((v) => ({
        docTitle: doc.title,
        docSlug: doc.slug,
        ...v,
      })),
    )
    .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-6 py-8">
      {/* Overview Hero */}
      <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#2563EB]">
              <Scale className="h-3.5 w-3.5" />
              WorkforceOS Legal & Privacy Foundation
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Privacy, Terms, Consent & Data Governance Center
            </h1>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Transparent privacy commitments, strictly opt-in cookie controls, statutory Indian
              HR/Payroll retention schedules, and auditable Data Subject Rights workflows for{' '}
              <span className="font-medium text-foreground">
                {company.legalName || company.companyName}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openPreferences}
              data-testid="hub-cookie-prefs-btn"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Cookie Preference Center
            </Button>
            <Button asChild size="sm">
              <Link href="/legal/requests">
                <UserCheck className="h-3.5 w-3.5" />
                Privacy Requests & Consent
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-border pt-5 sm:grid-cols-3">
          <div className="flex items-start gap-2.5 text-xs">
            <Building2 className="mt-0.5 h-4 w-4 text-primary" />
            <div>
              <p className="font-semibold text-foreground">Data Fiduciary / Employer</p>
              <p className="text-muted-foreground">
                {company.companyName} · {[company.city, company.state, company.country].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
            <div>
              <p className="font-semibold text-foreground">{dpoTitle}</p>
              <p className="text-muted-foreground">
                Privacy Contact:{' '}
                <a href={`mailto:${privacyEmail}`} className="font-medium text-primary hover:underline">
                  {privacyEmail}
                </a>
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 text-xs">
            <Cookie className="mt-0.5 h-4 w-4 text-primary" />
            <div>
              <p className="font-semibold text-foreground">Active Cookie State</p>
              <p className="text-muted-foreground">
                Status:{' '}
                <span className="font-medium text-foreground">
                  {cookieState.consentStatus.replace('_', ' ')}
                </span>{' '}
                · Optional Cookies:{' '}
                <span className="font-medium text-foreground">
                  {cookieState.nonEssentialActive ? 'Enabled by Consent' : 'Strictly Blocked'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Core Legal Policies */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Legal Documents & Policies</h2>
          <span className="text-xs text-muted-foreground">{documents.length} published instruments</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {documents.map((doc) => (
            <Card key={doc.id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default">v{doc.currentVersion}</Badge>
                  {doc.requiresConsent ? (
                    <Badge variant="outline" className="text-[11px]">
                      <FileCheck2 className="h-3 w-3" />
                      Trackable Consent
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[11px]">
                      Governance Notice
                    </Badge>
                  )}
                </div>
                <CardTitle className="pt-2">{doc.title}</CardTitle>
                <CardDescription className="line-clamp-3">{doc.subtitle}</CardDescription>
              </CardHeader>
              <CardFooter className="justify-between bg-muted/20">
                <span className="text-xs text-muted-foreground">
                  Effective {formatDate(doc.effectiveDate)}
                </span>
                <Button asChild variant="ghost" size="sm" className="text-primary">
                  <Link href={`/legal/${doc.slug}`}>
                    Read Policy
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>

      {/* Quick Action Cards: Privacy Rights vs Retention */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-primary" />
              Data Subject Rights & Consent Workflows
            </CardTitle>
            <CardDescription>
              Exercise Access, Correction, or Deletion rights with 30-day statutory SLA tracking.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-muted-foreground">
            <p>
              Employees and authorized WorkforceOS account holders can download machine-readable
              personal data packages (JSON), request profile corrections, or petition removal of
              non-statutory personal fields while keeping audit trails transparent.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/legal/requests">Open Privacy Requests Portal</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/legal/employee-privacy">Read Employee Privacy Notice</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-primary" />
              Data Retention Summary
            </CardTitle>
            <CardDescription>
              Statutory Indian payroll, tax, audit, and candidate minimization intervals.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {retentionRules.slice(0, 4).map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
              >
                <span className="font-medium text-foreground">{rule.categoryName}</span>
                <Badge variant="secondary">
                  {Math.round(rule.retentionMonths / 12)} Years ({rule.retentionMonths}m)
                </Badge>
              </div>
            ))}
            <div className="pt-1">
              <Button asChild variant="outline" size="sm">
                <Link href="/legal/retention">Inspect Full Retention Schedule</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cross-Document Version History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            Complete Legal Version History
          </CardTitle>
          <CardDescription>
            Auditable changelog of current and archived legal policy versions across WorkforceOS.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Document</th>
                <th className="py-2 pr-3 font-medium">Version</th>
                <th className="py-2 pr-3 font-medium">Effective Date</th>
                <th className="py-2 pr-3 font-medium">Summary of Changes</th>
                <th className="py-2 text-right font-medium">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {allVersionRows.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-3 font-medium text-foreground">{row.docTitle}</td>
                  <td className="py-2.5 pr-3">
                    v{row.version}{' '}
                    {row.isCurrent ? <Badge variant="success">Current</Badge> : <Badge variant="outline">Archived</Badge>}
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{formatDate(row.effectiveDate)}</td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{row.summaryOfChanges}</td>
                  <td className="py-2.5 text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/legal/${row.docSlug}`}>
                        <FileText className="h-3.5 w-3.5" />
                        Open
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
