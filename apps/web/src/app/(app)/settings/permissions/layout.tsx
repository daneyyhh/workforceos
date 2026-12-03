import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Permission Matrix",
    template: '%s | WorkforceOS',
  },
  description: "Review granular module-level permissions assigned across system roles.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
