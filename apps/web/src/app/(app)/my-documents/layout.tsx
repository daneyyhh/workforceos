import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Documents",
    template: '%s | WorkforceOS',
  },
  description: "Access personal employment letters, tax forms, and verified identity records.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
