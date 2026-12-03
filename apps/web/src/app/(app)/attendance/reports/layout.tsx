import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Analytics & Reports",
    template: '%s | WorkforceOS',
  },
  description: "Export detailed punctuality, work mode, and attendance summary reports.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
