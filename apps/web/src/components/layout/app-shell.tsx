'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { BrandLockup } from '@/components/brand';
import { LegalFooterLinks } from '@/components/legal/legal-shell';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { canAccessRoute, primaryRole, sanitizeSafeRedirectPath } from '@/lib/permissions';
import { Header } from './header';
import { Sidebar } from './sidebar';
import { cn } from '@/lib/utils';

export function AppShell({ children }: { children: ReactNode }) {
  const { me, loading, sessionExpired } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!loading && !me) {
      const currentFullPath =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      const safeNext = sanitizeSafeRedirectPath(currentFullPath) ?? (pathname !== '/' ? pathname : null);
      const nextParam = safeNext ? `next=${encodeURIComponent(safeNext)}` : '';
      const reasonParam = sessionExpired ? `${nextParam ? '&' : ''}reason=expired` : '';
      const query = `${nextParam}${reasonParam}`;
      router.replace(query ? `/login?${query}` : '/login');
    }
  }, [loading, me, pathname, router, sessionExpired]);

  useEffect(() => {
    if (!loading && me?.mustChangePassword && pathname !== '/change-password') {
      router.replace('/change-password?forced=1');
    }
  }, [loading, me, pathname, router]);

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

  if (loading || !me) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
        <BrandLockup />
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading your workspace…</p>
      </div>
    );
  }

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
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace navigation">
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
        <main className="flex-1">
          {canAccessRoute(me, pathname) ? (
            children
          ) : (
            <div className="page-shell flex min-h-[60vh] items-center justify-center">
              <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-muted text-danger">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-semibold text-foreground">Access restricted</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your current role (<span className="font-medium text-foreground">{primaryRole(me)}</span>) does not have permission to open <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{pathname}</code>.
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <Button asChild size="sm">
                    <Link href="/dashboard">Return to Dashboard</Link>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </main>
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
