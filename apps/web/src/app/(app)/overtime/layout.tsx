import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Overtime Management",
    template: '%s | WorkforceOS',
  },
  description: "Track, claim, and approve extra working hours and compensatory overtime rules.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
