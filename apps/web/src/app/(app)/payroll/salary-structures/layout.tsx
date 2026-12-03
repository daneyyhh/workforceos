import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Salary Structures",
    template: '%s | WorkforceOS',
  },
  description: "Assign compensation templates and CTC breakdowns across employee grades.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
