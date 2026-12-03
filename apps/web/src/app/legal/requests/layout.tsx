import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Privacy Requests & Consent',
  description:
    'Manage legal policy consents and submit audited Data Access, Correction or Deletion requests.',
  alternates: { canonical: '/legal/requests' },
};

export default function LegalRequestsLayout({ children }: { children: ReactNode }) {
  return children;
}
