import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Leave Calendar",
    template: '%s | WorkforceOS',
  },
  description: "Visualize upcoming approved time off and team availability across departments.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
