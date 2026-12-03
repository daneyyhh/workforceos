import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "System Health & Diagnostics",
    template: '%s | WorkforceOS',
  },
  description: "Monitor API connectivity, background queues, and database readiness checks.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
