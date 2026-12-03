import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Payroll Runs",
    template: '%s | WorkforceOS',
  },
  description: "Execute monthly payroll cycles, lock calculations, and disburse salaries.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
