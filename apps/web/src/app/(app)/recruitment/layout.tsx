import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Recruitment Hub",
    template: '%s | WorkforceOS',
  },
  description: "Manage open requisitions, candidate pipelines, interview schedules, and offers.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
