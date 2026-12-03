'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Cookie, Menu, Scale, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { BrandLockup } from '@/components/brand';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { useAuth } from '@/components/providers/auth-provider';
import { useCookieConsent } from '@/components/providers/cookie-consent-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LEGAL_NAV_LINKS } from './legal-types';

export function LegalFooterLinks({ compact }: { compact?: boolean }) {
  const { openPreferences } = useCookieConsent();

  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5', compact ? 'text-[11px]' : 'text-xs')}>
      <Link href="/legal/privacy" className="text-muted-foreground hover:text-foreground hover:underline">
        Privacy Policy
      </Link>
      <Link href="/legal/cookies" className="text-muted-foreground hover:text-foreground hover:underline">
        Cookie Policy
      </Link>
      <Link href="/legal/terms" className="text-muted-foreground hover:text-foreground hover:underline">
        Terms &amp; Conditions
      </Link>
      <Link href="/legal" className="text-muted-foreground hover:text-foreground hover:underline">
        Legal Hub
      </Link>
      <button
        type="button"
        onClick={openPreferences}
        data-testid="footer-cookie-preferences-btn"
        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
      >
        <Cookie className="h-3 w-3" />
        Cookie Preferences
      </button>
    </div>
  );
}

export function LegalShell({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  if (!loading && me) {
    return (
      <div className="min-h-screen bg-background">
        <div
          className={cn(
            'fixed inset-y-0 left-0 z-40 hidden lg:block',
            collapsed ? 'w-[72px]' : 'w-60',
          )}
        >
          <Sidebar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((value) => !value)}
          />
        </div>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <button
              type="button"
              aria-label="Close navigation overlay"
              className="absolute inset-0 bg-slate-950/50"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative h-full w-64 max-w-[85vw] animate-in slide-in-from-left duration-200">
              <Sidebar mobile onClose={() => setMobileOpen(false)} />
            </div>
          </div>
        ) : null}

        <div className={cn('flex min-h-screen flex-col transition-[margin]', collapsed ? 'lg:ml-[72px]' : 'lg:ml-60')}>
          <Header onOpenMobile={() => setMobileOpen(true)} />
          <div className="border-b border-border bg-surface/60 px-4 py-2.5 sm:px-6">
            <nav
              aria-label="Legal and privacy sections"
              className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1.5"
            >
              {LEGAL_NAV_LINKS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <main className="min-w-0 flex-1">{children}</main>
          <footer className="border-t border-border px-4 py-4 text-xs text-muted-foreground sm:px-6">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
              <span>© {new Date().getFullYear()} WorkforceOS. All rights reserved.</span>
              <LegalFooterLinks />
            </div>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open legal navigation menu"
              aria-expanded={mobileOpen}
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
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#475569] sm:inline-flex">
              <Scale className="h-3.5 w-3.5 text-[#2563EB]" />
              Trust &amp; Legal Center
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link href="/legal/requests">Privacy Requests</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/login">
                Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
        <div className="hidden border-t border-[#E2E8F0] bg-[#F8FAFC] md:block">
          <nav
            aria-label="Legal and privacy navigation"
            className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-1 px-6 py-2"
          >
            {LEGAL_NAV_LINKS.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Legal navigation drawer">
          <button
            type="button"
            aria-label="Close legal menu overlay"
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-white shadow-xl animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Link href="/" onClick={() => setMobileOpen(false)} aria-label="WorkforceOS homepage">
                <BrandLockup compact />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <nav aria-label="Mobile legal links" className="flex-1 space-y-1 overflow-y-auto p-3">
              {LEGAL_NAV_LINKS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-border p-4">
              <Button asChild className="w-full" onClick={() => setMobileOpen(false)}>
                <Link href="/login">Sign in to WorkforceOS</Link>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <main className="mx-auto min-w-0 max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>

      <footer className="border-t border-[#E2E8F0] bg-white px-4 py-5 text-xs text-[#64748B] sm:px-6">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <span>
            © {new Date().getFullYear()} WorkforceOS. All rights reserved. · Privacy Contact:{' '}
            <a href="mailto:privacy@workforceos.in" className="text-[#2563EB] hover:underline">
              privacy@workforceos.in
            </a>
          </span>
          <LegalFooterLinks />
        </div>
      </footer>
    </div>
  );
}
