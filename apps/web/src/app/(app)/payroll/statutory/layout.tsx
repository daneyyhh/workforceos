import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Statutory Compliance Rules",
    template: '%s | WorkforceOS',
  },
  description: "Configure EPF, ESI, Professional Tax, and TDS deduction slabs by effective date.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
