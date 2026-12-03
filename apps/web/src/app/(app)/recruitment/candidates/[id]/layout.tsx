import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Candidate Profile",
    template: '%s | WorkforceOS',
  },
  description: "Review applicant resume details, interview scorecards, and hiring stage history.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
