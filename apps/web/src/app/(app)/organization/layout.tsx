import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Organization Structure",
    template: '%s | WorkforceOS',
  },
  description: "Manage corporate entities, branches, and company organizational hierarchy.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
