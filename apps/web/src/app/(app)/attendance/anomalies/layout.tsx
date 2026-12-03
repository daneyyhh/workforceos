import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Anomalies",
    template: '%s | WorkforceOS',
  },
  description: "Investigate late arrivals, missed punches, and geofence compliance alerts.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
