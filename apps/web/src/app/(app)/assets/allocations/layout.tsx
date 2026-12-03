import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Asset Allocations",
    template: '%s | WorkforceOS',
  },
  description: "Track employee equipment assignments, handovers, and return history.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
