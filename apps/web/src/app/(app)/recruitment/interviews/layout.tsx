import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Interview Schedule",
    template: '%s | WorkforceOS',
  },
  description: "Coordinate technical and HR interview panels, feedback scorecards, and slots.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
