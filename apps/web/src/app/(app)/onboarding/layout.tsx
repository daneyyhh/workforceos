import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employee Onboarding",
    template: '%s | WorkforceOS',
  },
  description: "Manage new-hire orientation tasks, document collection, and IT provisioning.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
