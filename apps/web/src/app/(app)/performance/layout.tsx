import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Performance Management",
    template: '%s | WorkforceOS',
  },
  description: "Align company OKRs, appraisal cycles, and continuous employee evaluations.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
