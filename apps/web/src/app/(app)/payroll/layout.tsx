import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Payroll Overview",
    template: '%s | WorkforceOS',
  },
  description: "Oversee monthly salary runs, disbursements, statutory deductions, and payslips.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
