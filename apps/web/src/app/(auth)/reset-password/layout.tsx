import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Verify your reset token and configure a new secure WorkforceOS account password.',
  alternates: { canonical: '/reset-password' },
};

export default function ResetPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
