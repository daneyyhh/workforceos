import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Security & Audit Logs",
    template: '%s | WorkforceOS',
  },
  description: "Inspect chronological system activity trails, logins, and administrative actions.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
