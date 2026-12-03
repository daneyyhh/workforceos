import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Leave Balances",
    template: '%s | WorkforceOS',
  },
  description: "Track annual, sick, and casual leave entitlements across the workforce.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
