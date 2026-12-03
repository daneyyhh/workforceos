import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Employee Profile",
    template: '%s | WorkforceOS',
  },
  description: "Review your personal employment details, reporting manager, and account info.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
