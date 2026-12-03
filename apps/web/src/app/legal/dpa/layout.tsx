import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Data Processing Agreement',
  description:
    'Controller-processor commitments, technical security controls, sub-processor governance and breach notification SLAs.',
  alternates: { canonical: '/legal/dpa' },
};

export default function DpaLayout({ children }: { children: ReactNode }) {
  return children;
}
