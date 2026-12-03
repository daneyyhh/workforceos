import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Client Profile",
    template: '%s | WorkforceOS',
  },
  description: "Review client contract details, assigned teams, and staffing engagements.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
