import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Shift Management",
    template: '%s | WorkforceOS',
  },
  description: "Configure work shift schedules, grace windows, and roster templates.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
