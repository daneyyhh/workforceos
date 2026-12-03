import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employee Directory",
    template: '%s | WorkforceOS',
  },
  description: "Search, filter, and manage active employee profiles and reporting lines.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
