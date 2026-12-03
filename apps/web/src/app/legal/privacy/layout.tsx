import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Learn how WorkforceOS collects, processes, stores, shares, retains and safeguards personal and employee data.',
  alternates: { canonical: '/legal/privacy' },
  openGraph: {
    title: 'Privacy Policy | WorkforceOS',
    description: 'How WorkforceOS processes and protects employee and user personal information.',
    url: '/legal/privacy',
  },
};

export default function PrivacyLayout({ children }: { children: ReactNode }) {
  return children;
}
