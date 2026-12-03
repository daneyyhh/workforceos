import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Payroll Run Details",
    template: '%s | WorkforceOS',
  },
  description: "Inspect line-item salary breakdowns, deductions, and approval status for a run.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
