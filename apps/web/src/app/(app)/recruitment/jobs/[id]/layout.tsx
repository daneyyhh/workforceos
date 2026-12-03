import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Job Requisition Details",
    template: '%s | WorkforceOS',
  },
  description: "Inspect role requirements, headcount targets, and assigned candidate pipeline.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
