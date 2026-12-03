import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Offers",
    template: '%s | WorkforceOS',
  },
  description: "Track issued employment offers, candidate acceptances, and onboarding handoffs.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
