import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Compensation Structures",
    template: '%s | WorkforceOS',
  },
  description: "Review standardized salary structures and pay band configurations.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
