import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Employee Payslips",
    template: '%s | WorkforceOS',
  },
  description: "Generate, review, and distribute employee monthly salary statements.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
