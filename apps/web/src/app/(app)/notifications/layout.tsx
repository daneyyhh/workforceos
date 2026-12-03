import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Notifications Center",
    template: '%s | WorkforceOS',
  },
  description: "Review system alerts, approval requests, and workflow notifications.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
