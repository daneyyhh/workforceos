import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Attendance & Work Mode",
    template: '%s | WorkforceOS',
  },
  description: "Record daily check-ins, inspect punch logs, and submit regularization requests.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
