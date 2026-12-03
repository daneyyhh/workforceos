import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Company Profile Settings",
    template: '%s | WorkforceOS',
  },
  description: "Maintain registered company details, timezone, currency, and brand assets.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
