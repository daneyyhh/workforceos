import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description:
    'Read the rules governing authorized use, role accountability, data ownership, intellectual property and governance on WorkforceOS.',
  alternates: { canonical: '/legal/terms' },
  openGraph: {
    title: 'Terms & Conditions | WorkforceOS',
    description: 'Enterprise usage terms, RBAC responsibilities and governance rules for WorkforceOS.',
    url: '/legal/terms',
  },
};

export default function TermsLayout({ children }: { children: ReactNode }) {
  return children;
}
