import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Leave & Balances",
    template: '%s | WorkforceOS',
  },
  description: "Check personal leave balances and submit or track time-off requests.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
