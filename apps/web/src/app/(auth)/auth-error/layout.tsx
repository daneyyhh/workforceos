import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Authentication Notice',
  description: 'Review your WorkforceOS session status or return cleanly to enterprise login.',
  alternates: { canonical: '/auth-error' },
};

export default function AuthErrorLayout({ children }: { children: ReactNode }) {
  return children;
}
