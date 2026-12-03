import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Workforce Availability",
    template: '%s | WorkforceOS',
  },
  description: "Declare daily availability preferences and view upcoming team capacity.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
