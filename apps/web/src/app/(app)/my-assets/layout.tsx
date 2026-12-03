import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Assigned Assets",
    template: '%s | WorkforceOS',
  },
  description: "View hardware and company property currently assigned to your account.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
