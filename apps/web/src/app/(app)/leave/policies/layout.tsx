import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Leave Policies",
    template: '%s | WorkforceOS',
  },
  description: "Define accrual rates, carry-forward caps, and leave eligibility criteria.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
