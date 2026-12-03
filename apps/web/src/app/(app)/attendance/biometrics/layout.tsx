import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Biometric Attendance Integrations",
    template: '%s | WorkforceOS',
  },
  description: "Configure biometric devices, sync logs, and manage hardware attendance feeds.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
