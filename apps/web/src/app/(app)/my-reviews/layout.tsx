import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Performance Reviews",
    template: '%s | WorkforceOS',
  },
  description: "Track personal quarterly goals, self-assessments, and completed manager reviews.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
