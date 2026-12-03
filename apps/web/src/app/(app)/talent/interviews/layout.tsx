import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Interview Tracker",
    template: '%s | WorkforceOS',
  },
  description: "Manage upcoming hiring interviews and panel evaluation submissions.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
