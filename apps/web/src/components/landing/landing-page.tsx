'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Lock, Menu, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandLockup } from '@/components/brand';
import { LegalFooterLinks } from '@/components/legal/legal-shell';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';

const WORKSPACE_ROLES = [
  {
    role: 'HR Admin',
    scope: 'Company-wide Governance',
    summary: 'Employee directory, onboarding, organization hierarchy, talent pipeline, policies & audit trails.',
  },
  {
    role: 'Finance',
    scope: 'Payroll & Statutory',
    summary: 'Monthly payroll runs, prorated salary structures, EPF/ESIC/TDS computation & client retainers.',
  },
  {
    role: 'Manager',
    scope: 'Department & Team',
    summary: 'Shift rosters, daily attendance exception review, leave approvals, overtime & appraisals.',
  },
  {
    role: 'Employee',
    scope: 'Personal Self-Service',
    summary: 'Location-aware check-in, leave balance requests, encrypted PDF payslips & privacy rights.',
  },
];

const CORE_CAPABILITIES = [
  'Core HRMS & 4-Tier RBAC',
  'Decimal-Exact Indian Payroll',
  'Geofence & Biometric Sync',
  'Leave, Shifts & Overtime',
  'Talent & Onboarding',
  'Audit Logs & Legal Center',
];

const PUBLIC_NAV = [
  { label: 'Role Architecture', href: '#roles' },
  { label: 'Modules', href: '#modules' },
  { label: 'Trust & Legal', href: '/legal' },
  { label: 'Privacy Policy', href: '/legal/privacy' },
  { label: 'Terms & Conditions', href: '/legal/terms' },
];

export function LandingPageClient() {
  const { me, loading } = useAuth();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && me) {
      router.replace('/dashboard');
    }
  }, [loading, me, router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  if (me) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <BrandLockup />
        <p className="text-sm text-muted-foreground">Opening your WorkforceOS workspace…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link
              href="/"
              aria-label="WorkforceOS homepage"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BrandLockup />
            </Link>
          </div>

          <nav aria-label="Public navigation" className="hidden items-center gap-6 text-sm font-medium text-[#475569] md:flex">
            <a href="#roles" className="hover:text-[#0F172A]">Role Architecture</a>
            <a href="#modules" className="hover:text-[#0F172A]">Modules</a>
            <Link href="/legal" className="hover:text-[#0F172A]">Trust & Legal</Link>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link href="/legal">Privacy &amp; Terms</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/login">
                Sign in
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-white shadow-xl animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Link href="/" onClick={() => setMobileMenuOpen(false)} aria-label="WorkforceOS homepage">
                <BrandLockup compact />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <nav aria-label="Mobile menu" className="flex-1 space-y-1 p-3">
              {PUBLIC_NAV.map((item) =>
                item.href.startsWith('#') ? (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    {item.label}
                  </Link>
                ),
              )}
            </nav>
            <div className="border-t border-border p-4">
              <Button asChild className="w-full" onClick={() => setMobileMenuOpen(false)}>
                <Link href="/login">
                  Sign in to WorkforceOS
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <main className="flex-1">
        {/* Above-the-fold Hero Composition */}
        <section className="border-b border-[#E2E8F0] bg-white py-10 sm:py-12 lg:py-16">
          <div className="mx-auto grid max-w-[1280px] items-start gap-10 px-4 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            <div className="min-w-0 space-y-6">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Enterprise Human Resource Management System
              </p>

              <h1 className="type-hero-title text-[#0F172A]">
                One structured system for people operations, payroll and workforce control.
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-[#475569]">
                Built for <strong className="font-semibold text-[#0F172A]">HR teams, Finance, Managers, and Employees</strong>—WorkforceOS unifies employee records, server-timestamped attendance, shift rosters, leave approvals, Indian statutory payroll, and hiring inside an auditable four-role workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg" className="bg-[#0F172A] text-white hover:bg-[#1E293B]">
                  <Link href="/login">
                    Access WorkforceOS Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/legal">
                    Explore Legal &amp; Data Governance
                  </Link>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-[#E2E8F0] pt-6 sm:grid-cols-4">
                <div>
                  <p className="type-metric text-xl text-[#0F172A]">4 Roles</p>
                  <p className="mt-1 text-xs text-[#64748B]">Strict RBAC Boundaries</p>
                </div>
                <div>
                  <p className="type-metric text-xl text-[#0F172A]">INR · IST</p>
                  <p className="mt-1 text-xs text-[#64748B]">EPF, ESIC, PT &amp; TDS</p>
                </div>
                <div>
                  <p className="type-metric text-xl text-[#0F172A]">V2.0 Live</p>
                  <p className="mt-1 text-xs text-[#64748B]">Geofence &amp; Biometrics</p>
                </div>
                <div>
                  <p className="type-metric text-xl text-[#0F172A]">Audited</p>
                  <p className="mt-1 text-xs text-[#64748B]">Immutable Activity Log</p>
                </div>
              </div>
            </div>

            {/* Right Architectural Ledger: Role Matrix */}
            <div id="roles" className="surface-panel min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
                  Role-Governed Workspace Architecture
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569]">
                  <Lock className="h-3 w-3 text-[#2563EB]" />
                  HttpOnly JWT
                </span>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {WORKSPACE_ROLES.map((item) => (
                  <div key={item.role} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A]">{item.role}</p>
                      <span className="text-xs font-medium text-[#2563EB]">{item.scope}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">{item.summary}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs">
                <span className="text-[#475569]">Ready to sign in with your organizational account?</span>
                <Link href="/login" className="font-semibold text-[#2563EB] hover:underline">
                  Continue to Login →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Compact Capability Ledger Band */}
        <section id="modules" className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-8">
          <div className="surface-panel p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="type-eyebrow">Connected Suite</p>
                <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                  PostgreSQL-backed operational workflows with zero disconnected silos
                </p>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 md:grid-cols-3">
                {CORE_CAPABILITIES.map((cap) => (
                  <div key={cap} className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                    <span>{cap}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white px-4 py-5 text-xs text-[#64748B] sm:px-8">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <span>© {new Date().getFullYear()} WorkforceOS. All rights reserved.</span>
          <LegalFooterLinks />
        </div>
      </footer>
    </div>
  );
}
