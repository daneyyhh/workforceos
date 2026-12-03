import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Policy Settings",
    template: '%s | WorkforceOS',
  },
  description: "Configure grace periods, shift tolerances, and check-in geofence requirements.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
