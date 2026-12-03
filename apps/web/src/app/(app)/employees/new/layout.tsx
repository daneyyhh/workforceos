import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Add Employee",
    template: '%s | WorkforceOS',
  },
  description: "Create a new employee record with department, compensation, and system access.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
