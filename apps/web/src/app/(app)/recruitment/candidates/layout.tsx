import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Recruitment Candidates",
    template: '%s | WorkforceOS',
  },
  description: "Search and track applicants across active hiring stages and assessments.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
