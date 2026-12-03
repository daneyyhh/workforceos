import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Employee Privacy Notice',
  description:
    'Employer HR, attendance, payroll and lifecycle data processing disclosures for WorkforceOS employees.',
  alternates: { canonical: '/legal/employee-privacy' },
  openGraph: {
    title: 'Employee Privacy Notice | WorkforceOS',
    description: 'Workplace personal data transparency notice for WorkforceOS personnel.',
    url: '/legal/employee-privacy',
  },
};

export default function EmployeePrivacyLayout({ children }: { children: ReactNode }) {
  return children;
}
