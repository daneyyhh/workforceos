import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Candidate Profile",
    template: '%s | WorkforceOS',
  },
  description: "View applicant background, interview feedback, and offer readiness.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
