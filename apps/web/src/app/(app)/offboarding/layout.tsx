import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employee Offboarding",
    template: '%s | WorkforceOS',
  },
  description: "Coordinate exit checklists, asset returns, and final settlement clearances.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
