import type { Metadata } from 'next';
import { LandingPageClient } from '@/components/landing/landing-page';

export const metadata: Metadata = {
  title: {
    absolute: 'WorkforceOS | Complete HR Management Platform',
  },
  description:
    'Manage employee operations, attendance, leave, Indian statutory payroll, shift scheduling and recruitment from one role-governed enterprise workspace.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'WorkforceOS | Complete HR Management Platform',
    description:
      'Unified enterprise HR platform for HR teams, Finance, Managers and Employees.',
    url: '/',
  },
  robots: { index: true, follow: true },
};

export default function RootPage() {
  return <LandingPageClient />;
}
