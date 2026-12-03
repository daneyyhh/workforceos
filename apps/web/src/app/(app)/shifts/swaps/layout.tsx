import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Shift Swap Requests",
    template: '%s | WorkforceOS',
  },
  description: "Submit and approve peer shift exchange requests while maintaining coverage.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
