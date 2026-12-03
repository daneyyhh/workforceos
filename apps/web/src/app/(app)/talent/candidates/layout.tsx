import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Candidate Directory",
    template: '%s | WorkforceOS',
  },
  description: "Browse active talent pool candidates, skills, and hiring stage progress.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
