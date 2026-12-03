import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Client Accounts",
    template: '%s | WorkforceOS',
  },
  description: "Manage external client organizations, contracts, and billing contacts.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
