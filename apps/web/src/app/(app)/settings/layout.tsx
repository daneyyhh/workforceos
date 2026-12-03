import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "System Settings",
    template: '%s | WorkforceOS',
  },
  description: "Configure WorkforceOS platform preferences, access controls, and organizational defaults.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
