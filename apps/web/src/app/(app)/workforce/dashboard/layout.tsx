import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Workforce Command Center",
    template: '%s | WorkforceOS',
  },
  description: "Monitor live coverage, attendance anomalies, overtime alerts, and shift compliance.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
