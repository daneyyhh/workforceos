import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Teams & Squads",
    template: '%s | WorkforceOS',
  },
  description: "Organize cross-functional teams, team leads, and member assignments.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
