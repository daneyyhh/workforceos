import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Asset Registry",
    template: '%s | WorkforceOS',
  },
  description: "Manage company hardware, software licenses, and allocated assets.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
