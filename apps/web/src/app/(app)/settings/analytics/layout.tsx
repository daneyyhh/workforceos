import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Workforce Analytics Settings",
    template: '%s | WorkforceOS',
  },
  description: "Manage reporting thresholds, KPI targets, and dashboard configuration defaults.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
