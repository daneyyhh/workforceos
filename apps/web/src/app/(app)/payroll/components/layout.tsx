import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Salary Components",
    template: '%s | WorkforceOS',
  },
  description: "Configure earnings, allowances, and deduction formulas for payroll calculation.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
