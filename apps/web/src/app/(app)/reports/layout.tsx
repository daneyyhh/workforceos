import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Workforce Reports & Analytics",
    template: '%s | WorkforceOS',
  },
  description: "Generate real-time headcount, payroll, attendance, and attrition reports.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
