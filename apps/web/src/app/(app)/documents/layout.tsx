import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Document Repository",
    template: '%s | WorkforceOS',
  },
  description: "Manage company policies, employee onboarding records, and official documents.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
