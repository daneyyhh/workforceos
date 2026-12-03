import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description:
    'Review essential, session, functional and optional cookie categories and manage or withdraw consent anytime.',
  alternates: { canonical: '/legal/cookies' },
  openGraph: {
    title: 'Cookie Policy | WorkforceOS',
    description: 'Cookie inventory, durations and optional consent preferences for WorkforceOS.',
    url: '/legal/cookies',
  },
};

export default function CookiePolicyLayout({ children }: { children: ReactNode }) {
  return children;
}
