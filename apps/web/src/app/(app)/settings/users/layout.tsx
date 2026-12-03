import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "User Access Management",
    template: '%s | WorkforceOS',
  },
  description: "Provision user accounts, assign RBAC roles, and manage login statuses.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
