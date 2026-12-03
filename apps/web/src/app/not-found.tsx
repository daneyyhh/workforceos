'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Home, Scale } from 'lucide-react';
import { BrandLockup } from '@/components/brand';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  const { me } = useAuth();
  const router = useRouter();
  const homeHref = me ? '/dashboard' : '/';
  const homeLabel = me ? 'Return to Dashboard' : 'Return to Home';

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-5 sm:px-8">
          <Link
            href={homeHref}
            aria-label={me ? 'WorkforceOS dashboard' : 'WorkforceOS home'}
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandLockup />
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link href={me ? '/dashboard' : '/login'}>{me ? 'Open Workspace' : 'Sign in'}</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#2563EB]">
          ERROR 404
        </span>
        <h1 className="type-page-title mt-4 text-[#0F172A]">Page not found</h1>
        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#475569]">
          The page or workspace route you requested does not exist, may have moved, or the address
          contains a typo.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.back()}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Go Back
          </Button>
          <Button asChild size="sm" className="bg-[#0F172A] text-white hover:bg-[#1E293B]">
            <Link href={homeHref}>
              <Home className="h-3.5 w-3.5" />
              {homeLabel}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/legal">
              <Scale className="h-3.5 w-3.5" />
              Legal &amp; Support
            </Link>
          </Button>
        </div>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white px-5 py-4 text-center text-xs text-[#64748B]">
        © {new Date().getFullYear()} WorkforceOS. All rights reserved.
      </footer>
    </div>
  );
}
