import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Company Policies",
    template: '%s | WorkforceOS',
  },
  description: "Publish workplace handbooks, compliance policies, and mandatory employee acknowledgements.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
