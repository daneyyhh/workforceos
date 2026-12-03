import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Notification Preferences",
    template: '%s | WorkforceOS',
  },
  description: "Manage email, in-app, and approval reminder delivery settings.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
