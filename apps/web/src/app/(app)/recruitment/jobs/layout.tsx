import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Job Requisitions",
    template: '%s | WorkforceOS',
  },
  description: "Create, publish, and track open hiring requisitions across departments.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
