import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Departments",
    template: '%s | WorkforceOS',
  },
  description: "Organize company departments, reporting heads, and organizational units.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
