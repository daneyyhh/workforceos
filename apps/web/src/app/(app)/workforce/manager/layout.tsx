import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Manager Team Console",
    template: '%s | WorkforceOS',
  },
  description: "Oversee direct-report attendance, shift rosters, leave approvals, and availability.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
