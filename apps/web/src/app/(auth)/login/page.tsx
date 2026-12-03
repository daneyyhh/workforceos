import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in with your organizational credentials to access your role-governed WorkforceOS workspace.',
  alternates: { canonical: '/login' },
  openGraph: {
    title: 'Sign In | WorkforceOS',
    description: 'Secure authentication for HR Admin, Finance, Manager and Employee workspaces.',
    url: '/login',
  },
  robots: { index: true, follow: true },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-[#F8FAFC]" />}>
      <LoginForm />
    </Suspense>
  );
}
