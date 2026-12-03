import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LegalShell } from '@/components/legal/legal-shell';

export const metadata: Metadata = {
  title: {
    default: 'Legal & Privacy Center',
    template: '%s | WorkforceOS',
  },
  description:
    'Access WorkforceOS privacy policies, cookie controls, terms and conditions, data retention schedules and privacy rights workflows.',
  alternates: { canonical: '/legal' },
  openGraph: {
    title: 'Legal & Privacy Center | WorkforceOS',
    description:
      'Transparent governance, privacy policies, consent management and data retention documentation for WorkforceOS.',
    url: '/legal',
  },
  robots: { index: true, follow: true },
};

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <LegalShell>{children}</LegalShell>;
}
