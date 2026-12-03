import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Edit Employee Profile",
    template: '%s | WorkforceOS',
  },
  description: "Update employee employment details, manager assignment, and statutory information.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
