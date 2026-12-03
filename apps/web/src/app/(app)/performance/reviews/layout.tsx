import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Performance Reviews",
    template: '%s | WorkforceOS',
  },
  description: "Conduct appraisal cycles, manager evaluations, and feedback calibrations.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
