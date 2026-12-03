import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Leave Management",
    template: '%s | WorkforceOS',
  },
  description: "Review team leave balances, active absences, and leave policy rules.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
