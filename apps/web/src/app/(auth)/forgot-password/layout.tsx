import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Request a time-limited password reset link for your WorkforceOS enterprise account.',
  alternates: { canonical: '/forgot-password' },
};

export default function ForgotPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
