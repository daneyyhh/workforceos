import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Shift Roster Schedule",
    template: '%s | WorkforceOS',
  },
  description: "Plan and assign weekly 7-day employee shift coverage across departments.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
