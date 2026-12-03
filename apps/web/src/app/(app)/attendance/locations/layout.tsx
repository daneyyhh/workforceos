import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Geofences & Locations",
    template: '%s | WorkforceOS',
  },
  description: "Manage office coordinates, geofence radii, and authorized check-in sites.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
