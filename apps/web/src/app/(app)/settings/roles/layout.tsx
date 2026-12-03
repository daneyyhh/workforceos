import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Role-Based Access Control",
    template: '%s | WorkforceOS',
  },
  description: "Inspect capabilities for HR Admin, Finance, Manager, and Employee roles.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
