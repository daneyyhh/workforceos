import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Recruitment Pipeline",
    template: '%s | WorkforceOS',
  },
  description: "Track candidates across active hiring stages using visual board controls.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
