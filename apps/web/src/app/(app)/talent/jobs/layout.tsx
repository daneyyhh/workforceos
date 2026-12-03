import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Job Openings",
    template: '%s | WorkforceOS',
  },
  description: "Review active job requisitions, hiring managers, and applicant counts.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
