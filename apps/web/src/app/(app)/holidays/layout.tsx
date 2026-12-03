import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Holiday Calendar",
    template: '%s | WorkforceOS',
  },
  description: "Configure organization-wide public holidays and regional non-working days.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
