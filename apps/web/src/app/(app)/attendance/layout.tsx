import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Management",
    template: '%s | WorkforceOS',
  },
  description: "Monitor daily check-ins, work modes, and attendance compliance across teams.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
