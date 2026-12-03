import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Job Details",
    template: '%s | WorkforceOS',
  },
  description: "Inspect requisition criteria, compensation range, and pipeline conversion metrics.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
