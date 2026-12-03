import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employment Offers",
    template: '%s | WorkforceOS',
  },
  description: "Issue, track, and finalize candidate offer letters and joining statuses.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
