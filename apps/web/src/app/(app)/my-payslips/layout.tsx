import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "My Payslips",
    template: '%s | WorkforceOS',
  },
  description: "View monthly salary statements and download verified PDF payslips.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
