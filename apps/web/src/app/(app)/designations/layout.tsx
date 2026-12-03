import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Designations & Job Grades",
    template: '%s | WorkforceOS',
  },
  description: "Maintain standard job titles, bands, and role classifications across teams.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
