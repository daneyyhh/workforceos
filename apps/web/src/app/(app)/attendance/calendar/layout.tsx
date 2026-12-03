import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Team Attendance Calendar",
    template: '%s | WorkforceOS',
  },
  description: "View monthly workforce attendance status, holidays, and leave overlaps.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
