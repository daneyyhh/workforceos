import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Acquisition",
    template: '%s | WorkforceOS',
  },
  description: "Oversee hiring velocity, open job requisitions, interviews, and candidate pipelines.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
