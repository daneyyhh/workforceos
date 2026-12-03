import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employee Profile",
    template: '%s | WorkforceOS',
  },
  description: "Inspect employee role, attendance summary, documents, and compensation overview.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
