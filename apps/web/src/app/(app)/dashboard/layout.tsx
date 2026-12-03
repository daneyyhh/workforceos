import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Executive Dashboard",
    template: '%s | WorkforceOS',
  },
  description: "Monitor real-time workforce headcount, attendance, payroll, and pending approvals.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
