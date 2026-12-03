import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Regularization",
    template: '%s | WorkforceOS',
  },
  description: "Review and approve employee attendance correction and regularization requests.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
