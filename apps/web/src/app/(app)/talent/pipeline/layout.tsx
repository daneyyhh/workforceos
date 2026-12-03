import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Talent Pipeline Board",
    template: '%s | WorkforceOS',
  },
  description: "Move applicants between hiring stages and review stage conversion metrics.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
