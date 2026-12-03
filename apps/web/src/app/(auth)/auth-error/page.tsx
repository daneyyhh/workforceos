'use client';

import { ArrowLeft, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import {
  AuthenticationFeedback,
  descriptorForReason,
  type AuthErrorCategory,
} from '@/components/auth/AuthenticationFeedback';

const ERROR_COPY: Record<AuthErrorCategory, { heading: string; subtitle: string }> = {
  'invalid-credentials': {
    heading: 'Sign in required',
    subtitle: 'Your email address or password could not be verified.',
  },
  deactivated: {
    heading: 'Account deactivated',
    subtitle: 'Access to this WorkforceOS workspace has been suspended or revoked.',
  },
  expired: {
    heading: 'Session expired',
    subtitle: 'Your authenticated session ended due to inactivity or a security update.',
  },
  unauthorized: {
    heading: 'Unauthorized access',
    subtitle: 'Your assigned role does not include permission for this resource.',
  },
  'rate-limited': {
    heading: 'Rate limit reached',
    subtitle: 'Temporary cooldown active after repeated sign-in requests.',
  },
  'server-error': {
    heading: 'Temporary server error',
    subtitle: 'WorkforceOS authentication could not be reached right now.',
  },
};

function AuthErrorContent() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get('type') ?? 'unauthorized';
  const descriptor =
    descriptorForReason(typeParam) ?? descriptorForReason('unauthorized')!;
  const meta = ERROR_COPY[descriptor.category];

  return (
    <div className="space-y-7">
      <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#DC2626]">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </div>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-[1.75rem]">
          {meta.heading}
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">{meta.subtitle}</p>
      </header>

      <AuthenticationFeedback feedback={descriptor} />

      <div className="space-y-3 pt-1">
        <Link
          href="/login"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Return to sign in</span>
        </Link>
        <Link
          href="/forgot-password"
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] motion-reduce:transition-none"
        >
          Reset your password
        </Link>
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-[#F8FAFC]" />}>
      <AuthErrorContent />
    </Suspense>
  );
}
