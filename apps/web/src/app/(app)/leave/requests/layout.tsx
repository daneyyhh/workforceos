import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Leave Requests",
    template: '%s | WorkforceOS',
  },
  description: "Submit, approve, or decline employee time-off requests with manager oversight.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
